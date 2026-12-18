//! Port of `src/formula/compiled.ts`: compiling a formula, its fingerprints,
//! and evaluating it with a record of inputs.
//!
//! What exists in the reference only because a JavaScript object has an
//! identity has no counterpart: the constructor token, the `WeakSet` of
//! instances, `isCompiledFormula`, freezing. A [`CompiledFormula`] is a value
//! whose fields are read through methods, so what is evaluated is what was
//! fingerprinted. The check that a compiled formula was made by an engine with
//! the same options is [`CompiledFormula::assert_compatible_with_options`],
//! for the wrapper that keeps compiled formulas on the caller's side.
//!
//! Compiling opens no work budget (whatever budget the caller is inside
//! charges it, as in the reference); evaluating opens one in decimal mode and
//! none in number mode.

use std::collections::{BTreeMap, BTreeSet};

use crate::audit::canonical_json::canonical_json;
use crate::audit::fingerprint::{fingerprint_canonical, fingerprint_text_str};
use crate::details;
use crate::engine::options::NormalizedCalculationEngineOptions;
use crate::errors::{EngineError, ErrorCode, Failure, make_error};
use crate::evaluator::evaluate::evaluate_ast;
use crate::formula::diagnostics::CalculationDiagnostic;
use crate::formula::normalize::{ast_to_canonical_value, format_normalized_formula, normalize_ast};
use crate::js;
use crate::numeric::NumericMode;
use crate::numeric::backend::{DecimalBackend, NumberBackend};
use crate::numeric::decimal::{DecimalParseOptions, with_arithmetic_budget};
use crate::numeric::number_text::{canonical_round_trip_number, parse_number};
use crate::numeric::types::{NumericBackend, NumericOutput};
use crate::parser::ast::FormulaAstNode;
use crate::parser::identifiers::{assert_safe_identifier, assert_safe_identifier_record};
use crate::parser::parser::parse_formula;
use crate::parser::validate::{AllowedVariables, AstValidationOptions, validate_ast};
use crate::validation::shape::{
    assert_allowed_keys, assert_boolean, assert_dense_array, assert_no_dangerous_keys,
    assert_plain_record, value_kind,
};
use crate::value::{JsValue, Record};

/// `COMPILED_FORMULA_COMPATIBILITY_MARKER`.
pub const COMPILED_FORMULA_COMPATIBILITY_MARKER: &str =
    "@calibra-facil/math-engine/CompiledFormula/2026-05";

/// `COMPILE_OPTION_KEYS`.
const COMPILE_OPTION_KEYS: [&str; 1] = ["allowedVariables"];
/// `EVALUATION_OPTION_KEYS`.
const EVALUATION_OPTION_KEYS: [&str; 1] = ["rejectUnusedInputs"];
/// `new Set([...COMPILE_OPTION_KEYS, ...EVALUATION_OPTION_KEYS])`.
const FORMULA_OPTION_KEYS: [&str; 2] = ["allowedVariables", "rejectUnusedInputs"];

/// `CompileFormulaOptions`, checked.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct CompileFormulaOptions {
    /// The names, in the caller's order (duplicates kept).
    pub allowed_variables: Option<Vec<String>>,
}

/// `FormulaEvaluationOptions`, checked.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct FormulaEvaluationOptions {
    /// `None` when not given: the engine's `rejectUnusedInputs` then holds.
    pub reject_unused_inputs: Option<bool>,
}

/// `FormulaEvaluationResult`.
#[derive(Clone, Debug)]
pub struct FormulaEvaluationResult {
    pub value: NumericOutput,
    pub value_text: String,
    pub diagnostics: Vec<CalculationDiagnostic>,
    pub variables: Vec<String>,
    pub normalized_formula: String,
    pub normalized_ast: String,
    pub formula_fingerprint: String,
    pub calculation_fingerprint: String,
}

impl FormulaEvaluationResult {
    /// The object the reference returns, in its key order.
    #[must_use]
    pub fn to_js(&self) -> JsValue {
        JsValue::object(vec![
            ("value".to_owned(), self.value.to_js()),
            ("valueText".to_owned(), JsValue::from(&self.value_text)),
            (
                "diagnostics".to_owned(),
                JsValue::Array(
                    self.diagnostics
                        .iter()
                        .map(CalculationDiagnostic::to_js)
                        .collect(),
                ),
            ),
            (
                "variables".to_owned(),
                JsValue::string_array(&self.variables),
            ),
            (
                "normalizedFormula".to_owned(),
                JsValue::from(&self.normalized_formula),
            ),
            (
                "normalizedAst".to_owned(),
                JsValue::from(&self.normalized_ast),
            ),
            (
                "formulaFingerprint".to_owned(),
                JsValue::from(&self.formula_fingerprint),
            ),
            (
                "calculationFingerprint".to_owned(),
                JsValue::from(&self.calculation_fingerprint),
            ),
        ])
    }
}

/// `CompiledFormulaMetadata`.
#[derive(Clone, Debug, PartialEq)]
pub struct CompiledFormulaMetadata {
    pub formula_text: String,
    pub normalized_formula: String,
    pub normalized_ast: String,
    pub formula_fingerprint: String,
    pub ast_fingerprint: String,
    pub options_fingerprint: String,
    pub compatibility_marker: &'static str,
    pub engine_version: &'static str,
    pub numeric_mode: NumericMode,
    pub decimal_precision: usize,
    pub max_exponent_magnitude: f64,
    pub max_numeric_input_length: f64,
    pub max_significant_digits: f64,
    pub variables: Vec<String>,
    pub node_count: usize,
    pub ast_depth: usize,
}

impl CompiledFormulaMetadata {
    /// The object `metadata()` returns, in its key order.
    #[must_use]
    pub fn to_js(&self) -> JsValue {
        let text = |key: &str, value: &str| (key.to_owned(), JsValue::from(value));
        JsValue::object(vec![
            text("formulaText", &self.formula_text),
            text("normalizedFormula", &self.normalized_formula),
            text("normalizedAst", &self.normalized_ast),
            text("formulaFingerprint", &self.formula_fingerprint),
            text("astFingerprint", &self.ast_fingerprint),
            text("optionsFingerprint", &self.options_fingerprint),
            text("compatibilityMarker", self.compatibility_marker),
            text("engineVersion", self.engine_version),
            text("numericMode", self.numeric_mode.as_str()),
            (
                "decimalPrecision".to_owned(),
                JsValue::from_usize(self.decimal_precision),
            ),
            (
                "maxExponentMagnitude".to_owned(),
                JsValue::from(self.max_exponent_magnitude),
            ),
            (
                "maxNumericInputLength".to_owned(),
                JsValue::from(self.max_numeric_input_length),
            ),
            (
                "maxSignificantDigits".to_owned(),
                JsValue::from(self.max_significant_digits),
            ),
            (
                "variables".to_owned(),
                JsValue::string_array(&self.variables),
            ),
            ("nodeCount".to_owned(), JsValue::from_usize(self.node_count)),
            ("astDepth".to_owned(), JsValue::from_usize(self.ast_depth)),
        ])
    }
}

/// `decimalParseOptions(options)`: the limits a formula's literals are parsed
/// with. The digit limit is `maxSignificantDigits`, not the literal-length
/// limit (the reference's audit fixed that binding).
fn decimal_parse_options(options: &NormalizedCalculationEngineOptions) -> DecimalParseOptions {
    DecimalParseOptions::new(
        options.max_exponent_magnitude,
        options.max_number_literal_length,
        options.max_significant_digits,
    )
}

/// `compilationOptionsCanonical(options)`, in the reference's key order.
fn compilation_options_canonical(options: &NormalizedCalculationEngineOptions) -> JsValue {
    let number = |key: &str, value: f64| (key.to_owned(), JsValue::from(value));
    JsValue::object(vec![
        (
            "compatibilityMarker".to_owned(),
            JsValue::from(COMPILED_FORMULA_COMPATIBILITY_MARKER),
        ),
        (
            "engineVersion".to_owned(),
            JsValue::from(options.engine_version),
        ),
        (
            "numericMode".to_owned(),
            JsValue::from(options.numeric_mode.as_str()),
        ),
        (
            "angleMode".to_owned(),
            JsValue::from(options.angle_mode.as_str()),
        ),
        (
            "decimalPrecision".to_owned(),
            JsValue::from_usize(options.decimal_precision),
        ),
        number("maxExpressionLength", options.max_expression_length),
        number("maxAstDepth", options.max_ast_depth),
        number("maxAstNodes", options.max_ast_nodes),
        number("maxIdentifierLength", options.max_identifier_length),
        number("maxNumberLiteralLength", options.max_number_literal_length),
        number("maxExponentMagnitude", options.max_exponent_magnitude),
        number("maxNumericInputLength", options.max_numeric_input_length),
        number("maxSignificantDigits", options.max_significant_digits),
    ])
}

/// `compiledFormulaOptionsFingerprint(options)`.
pub fn compiled_formula_options_fingerprint(
    options: &NormalizedCalculationEngineOptions,
) -> Result<String, Failure> {
    fingerprint_canonical(&compilation_options_canonical(options), None)
}

/// `assertFormulaExpression`: the type in the error is `typeof`, with `null`
/// for null (an array is `"object"` here, not `"array"`).
fn assert_formula_expression(expression: &JsValue) -> Result<&str, EngineError> {
    match expression {
        JsValue::String(text) => Ok(text),
        other => Err(make_error(
            ErrorCode::InvalidInputShape,
            "Formula expression must be a string.",
            Some(details! {
                "path" => "formula",
                "valueType" => match other {
                    JsValue::Null => "null",
                    _ => js::type_of(other),
                },
            }),
        )),
    }
}

/// `assertCompileFormulaOptions(value)`; `None` and `undefined` are `{}`.
pub fn assert_compile_formula_options(
    value: Option<&JsValue>,
) -> Result<CompileFormulaOptions, EngineError> {
    let Some(value) = value.filter(|value| !value.is_undefined()) else {
        return Ok(CompileFormulaOptions::default());
    };
    let record = assert_plain_record(
        value,
        "compileOptions",
        ErrorCode::InvalidInputShape,
        "Formula compile options must be a plain object.",
    )?;
    assert_no_dangerous_keys(record, "compileOptions", ErrorCode::InvalidInputShape)?;
    assert_allowed_keys(
        record,
        &COMPILE_OPTION_KEYS,
        "compileOptions",
        ErrorCode::UnsupportedInputField,
    )?;
    let Some(given) = record.get("allowedVariables") else {
        return Ok(CompileFormulaOptions::default());
    };
    let JsValue::Array(elements) = given else {
        return Err(make_error(
            ErrorCode::InvalidInputShape,
            "compileOptions.allowedVariables must be an array of strings.",
            Some(details! {
                "path" => "compileOptions.allowedVariables",
                "valueType" => value_kind(given),
            }),
        ));
    };
    assert_dense_array(
        elements,
        "compileOptions.allowedVariables",
        ErrorCode::InvalidInputShape,
    )?;
    let mut names = Vec::with_capacity(elements.len());
    for (index, element) in elements.iter().enumerate() {
        let JsValue::String(name) = element else {
            return Err(make_error(
                ErrorCode::InvalidInputShape,
                "compileOptions.allowedVariables entries must be strings.",
                Some(details! {
                    "path" => format!("compileOptions.allowedVariables[{index}]"),
                    "valueType" => value_kind(element),
                }),
            ));
        };
        names.push(name.clone());
    }
    Ok(CompileFormulaOptions {
        allowed_variables: Some(names),
    })
}

/// `assertFormulaEvaluationOptions(value)`; `None` and `undefined` are `{}`.
pub fn assert_formula_evaluation_options(
    value: Option<&JsValue>,
) -> Result<FormulaEvaluationOptions, EngineError> {
    let Some(value) = value.filter(|value| !value.is_undefined()) else {
        return Ok(FormulaEvaluationOptions::default());
    };
    let record = assert_plain_record(
        value,
        "evaluationOptions",
        ErrorCode::InvalidInputShape,
        "Formula evaluation options must be a plain object.",
    )?;
    assert_no_dangerous_keys(record, "evaluationOptions", ErrorCode::InvalidInputShape)?;
    assert_allowed_keys(
        record,
        &EVALUATION_OPTION_KEYS,
        "evaluationOptions",
        ErrorCode::UnsupportedInputField,
    )?;
    let reject_unused_inputs = match record.get("rejectUnusedInputs") {
        None => None,
        // `?? this.options.rejectUnusedInputs`: an own `undefined` cannot
        // reach here (assertBoolean refuses it), so `Some` is a boolean.
        Some(given) => Some(assert_boolean(
            given,
            "evaluationOptions.rejectUnusedInputs",
            ErrorCode::InvalidInputShape,
        )?),
    };
    Ok(FormulaEvaluationOptions {
        reject_unused_inputs,
    })
}

/// `splitFormulaOptions(value)`: the options of `evaluateFormula`, the compile
/// ones and the evaluation ones each handed to its own check (members whose
/// value is `undefined` dropped).
pub fn split_formula_options(
    value: Option<&JsValue>,
) -> Result<(CompileFormulaOptions, FormulaEvaluationOptions), EngineError> {
    let Some(value) = value.filter(|value| !value.is_undefined()) else {
        return Ok((
            CompileFormulaOptions::default(),
            FormulaEvaluationOptions::default(),
        ));
    };
    let record = assert_plain_record(
        value,
        "options",
        ErrorCode::InvalidInputShape,
        "Formula options must be a plain object.",
    )?;
    assert_no_dangerous_keys(record, "options", ErrorCode::InvalidInputShape)?;
    assert_allowed_keys(
        record,
        &FORMULA_OPTION_KEYS,
        "options",
        ErrorCode::UnsupportedInputField,
    )?;
    let mut compile = Record::new();
    let mut evaluation = Record::new();
    for (key, member) in record.entries() {
        if member.is_undefined() {
            continue;
        }
        if COMPILE_OPTION_KEYS.contains(&key) {
            compile.push(key, member.clone());
        } else {
            evaluation.push(key, member.clone());
        }
    }
    Ok((
        assert_compile_formula_options(Some(&JsValue::Object(compile)))?,
        assert_formula_evaluation_options(Some(&JsValue::Object(evaluation)))?,
    ))
}

/// `CompiledFormula`.
#[derive(Clone, Debug)]
pub struct CompiledFormula {
    ast: FormulaAstNode,
    formula_text: String,
    normalized_formula: String,
    normalized_ast: String,
    formula_fingerprint: String,
    ast_fingerprint: String,
    options_fingerprint: String,
    variables: Vec<String>,
    node_count: usize,
    ast_depth: usize,
    options: NormalizedCalculationEngineOptions,
}

/// `compileFormulaInternal(expression, options, compileOptions)`, for an
/// expression and compile options as the caller gave them (`None` is `{}`).
pub fn compile_formula_internal(
    expression: &JsValue,
    options: &NormalizedCalculationEngineOptions,
    compile_options: Option<&JsValue>,
) -> Result<CompiledFormula, Failure> {
    let formula_text = assert_formula_expression(expression)?;
    let compile_options = assert_compile_formula_options(compile_options)?;
    compile_formula_text(formula_text, options, &compile_options)
}

/// `compileFormulaInternal` for a text and options already checked (what the
/// measurement model passes: `{ allowedVariables: symbols }`).
pub fn compile_formula_text(
    formula_text: &str,
    options: &NormalizedCalculationEngineOptions,
    compile_options: &CompileFormulaOptions,
) -> Result<CompiledFormula, Failure> {
    // `new Set(allowedVariables)`: each distinct name once, in first-seen
    // order, checked as the key of a one-entry record.
    let allowed = match &compile_options.allowed_variables {
        None => AllowedVariables::Any,
        Some(names) => {
            let mut set = BTreeSet::new();
            for name in names {
                if set.insert(name.clone()) {
                    assert_safe_identifier(name, options.max_identifier_length)?;
                }
            }
            AllowedVariables::Only(set)
        }
    };
    let limits = options.formula_limits();
    let ast = parse_formula(formula_text, &limits)?;
    let validation = validate_ast(
        &ast,
        &limits,
        &AstValidationOptions {
            allowed_variables: allowed,
        },
    )?;
    // From here on the tree is at most `maxAstDepth` (500) deep: every walk
    // below recurses within that bound.
    let literal_options = decimal_parse_options(options);
    let normalized_formula = format_normalized_formula(&ast, &literal_options)?;
    let normalized_ast = normalize_ast(&ast, &literal_options)?;
    let ast_fingerprint = fingerprint_text_str(&normalized_ast, "ast-sha256");
    let options_fingerprint = compiled_formula_options_fingerprint(options)?;
    let formula_fingerprint = fingerprint_canonical(
        &JsValue::object(vec![
            ("kind".to_owned(), JsValue::from("formula")),
            ("raw".to_owned(), JsValue::from(formula_text)),
            (
                "normalizedAst".to_owned(),
                ast_to_canonical_value(&ast, &literal_options)?,
            ),
            ("astFingerprint".to_owned(), JsValue::from(&ast_fingerprint)),
            (
                "optionsFingerprint".to_owned(),
                JsValue::from(&options_fingerprint),
            ),
            (
                "compatibilityMarker".to_owned(),
                JsValue::from(COMPILED_FORMULA_COMPATIBILITY_MARKER),
            ),
            (
                "engineVersion".to_owned(),
                JsValue::from(options.engine_version),
            ),
        ]),
        None,
    )?;
    Ok(CompiledFormula {
        ast,
        formula_text: formula_text.to_owned(),
        normalized_formula,
        normalized_ast,
        formula_fingerprint,
        ast_fingerprint,
        options_fingerprint,
        variables: validation.variables,
        node_count: validation.node_count,
        ast_depth: validation.depth,
        options: options.clone(),
    })
}

impl CompiledFormula {
    /// `ast`: validated, at most `maxAstDepth` deep.
    #[must_use]
    pub fn ast(&self) -> &FormulaAstNode {
        &self.ast
    }

    /// `formulaText`.
    #[must_use]
    pub fn formula_text(&self) -> &str {
        &self.formula_text
    }

    /// `normalizedFormula`.
    #[must_use]
    pub fn normalized_formula(&self) -> &str {
        &self.normalized_formula
    }

    /// `normalizedAst`.
    #[must_use]
    pub fn normalized_ast(&self) -> &str {
        &self.normalized_ast
    }

    /// `formulaFingerprint`.
    #[must_use]
    pub fn formula_fingerprint(&self) -> &str {
        &self.formula_fingerprint
    }

    /// `astFingerprint`.
    #[must_use]
    pub fn ast_fingerprint(&self) -> &str {
        &self.ast_fingerprint
    }

    /// `optionsFingerprint`.
    #[must_use]
    pub fn options_fingerprint(&self) -> &str {
        &self.options_fingerprint
    }

    /// `variables`: the distinct names, sorted by UTF-16 code units.
    #[must_use]
    pub fn variables(&self) -> &[String] {
        &self.variables
    }

    /// `nodeCount`.
    #[must_use]
    pub fn node_count(&self) -> usize {
        self.node_count
    }

    /// `astDepth`.
    #[must_use]
    pub fn ast_depth(&self) -> usize {
        self.ast_depth
    }

    /// The options of the engine that compiled it.
    #[must_use]
    pub fn options(&self) -> &NormalizedCalculationEngineOptions {
        &self.options
    }

    /// `metadata()`.
    #[must_use]
    pub fn metadata(&self) -> CompiledFormulaMetadata {
        CompiledFormulaMetadata {
            formula_text: self.formula_text.clone(),
            normalized_formula: self.normalized_formula.clone(),
            normalized_ast: self.normalized_ast.clone(),
            formula_fingerprint: self.formula_fingerprint.clone(),
            ast_fingerprint: self.ast_fingerprint.clone(),
            options_fingerprint: self.options_fingerprint.clone(),
            compatibility_marker: COMPILED_FORMULA_COMPATIBILITY_MARKER,
            engine_version: self.options.engine_version,
            numeric_mode: self.options.numeric_mode,
            decimal_precision: self.options.decimal_precision,
            max_exponent_magnitude: self.options.max_exponent_magnitude,
            max_numeric_input_length: self.options.max_numeric_input_length,
            max_significant_digits: self.options.max_significant_digits,
            variables: self.variables.clone(),
            node_count: self.node_count,
            ast_depth: self.ast_depth,
        }
    }

    /// `assertCompatibleWithOptions(options)`: the options fingerprint of the
    /// engine that compiled it must be the current engine's.
    pub fn assert_compatible_with_options(
        &self,
        options: &NormalizedCalculationEngineOptions,
    ) -> Result<(), Failure> {
        let expected = compiled_formula_options_fingerprint(options)?;
        if self.options_fingerprint != expected {
            return Err(make_error(
                ErrorCode::IncompatibleCompiledFormula,
                "CompiledFormula was created with engine options that are incompatible with the current engine.",
                Some(details! {
                    "formulaFingerprint" => &self.formula_fingerprint,
                    "compiledOptionsFingerprint" => &self.options_fingerprint,
                    "expectedOptionsFingerprint" => expected,
                    "compiledNumericMode" => self.options.numeric_mode.as_str(),
                    "currentNumericMode" => options.numeric_mode.as_str(),
                    "compiledEngineVersion" => self.options.engine_version,
                    "currentEngineVersion" => options.engine_version,
                    "suggestedRemediation" => "Compile the formula with the same engine/options that will evaluate it, or pass the formula text instead.",
                }),
            )
            .into());
        }
        Ok(())
    }

    /// `evaluate(inputs, evaluationOptions)`, the options as the caller gave
    /// them (`None` is `{}`).
    pub fn evaluate(
        &self,
        inputs: &JsValue,
        evaluation_options: Option<&JsValue>,
    ) -> Result<FormulaEvaluationResult, Failure> {
        let options = assert_formula_evaluation_options(evaluation_options)?;
        self.evaluate_with(inputs, options)
    }

    /// `evaluate` with options already checked. In decimal mode the whole
    /// evaluation, from the input checks to the fingerprint, runs inside one
    /// work budget (a budget already open is shared); in number mode none is
    /// opened.
    pub fn evaluate_with(
        &self,
        inputs: &JsValue,
        evaluation_options: FormulaEvaluationOptions,
    ) -> Result<FormulaEvaluationResult, Failure> {
        let precision = js::usize_to_f64(self.options.decimal_precision);
        match self.options.numeric_mode {
            NumericMode::Number => self.evaluate_with_backend(
                inputs,
                evaluation_options,
                &NumberBackend::new(
                    precision,
                    self.options.max_exponent_magnitude,
                    self.options.max_numeric_input_length,
                    self.options.max_significant_digits,
                ),
            ),
            NumericMode::Decimal => with_arithmetic_budget(|| {
                self.evaluate_with_backend(
                    inputs,
                    evaluation_options,
                    &DecimalBackend::new(
                        precision,
                        self.options.max_exponent_magnitude,
                        self.options.max_numeric_input_length,
                        self.options.max_significant_digits,
                    ),
                )
            }),
        }
    }

    /// `evaluateWithBackend(inputs, evaluationOptions, backend)`.
    fn evaluate_with_backend<B: NumericBackend>(
        &self,
        inputs: &JsValue,
        evaluation_options: FormulaEvaluationOptions,
        backend: &B,
    ) -> Result<FormulaEvaluationResult, Failure> {
        let record = assert_plain_record(
            inputs,
            "inputs",
            ErrorCode::InvalidFormulaInputs,
            "Formula inputs must be a plain object.",
        )?;
        assert_no_dangerous_keys(record, "inputs", ErrorCode::InvalidFormulaInputs)?;
        assert_safe_identifier_record(record, self.options.max_identifier_length)?;
        let reject_unused_inputs = evaluation_options
            .reject_unused_inputs
            .unwrap_or(self.options.reject_unused_inputs);

        let mut scope: BTreeMap<String, B::Value> = BTreeMap::new();
        for variable in &self.variables {
            // No property of the record is an accessor (assertPlainRecord),
            // so an own property has a value.
            let Some(given) = record.get(variable) else {
                return Err(make_error(
                    ErrorCode::MissingInput,
                    "Formula input is missing a required variable.",
                    Some(details! {
                        "identifier" => variable,
                        "variable" => variable,
                        "path" => format!("inputs.{variable}"),
                    }),
                )
                .into());
            };
            let value = backend.from_input(given, variable)?;
            scope.insert(variable.clone(), value);
        }

        if reject_unused_inputs {
            for key in record.keys() {
                if !self.variables.iter().any(|variable| variable == key) {
                    return Err(make_error(
                        ErrorCode::UnknownIdentifier,
                        "Evaluation input contains a variable not used by the formula.",
                        Some(details! {
                            "identifier" => key,
                            "variable" => key,
                            "path" => format!("inputs.{key}"),
                        }),
                    )
                    .into());
                }
            }
        }

        let raw_value = evaluate_ast(&self.ast, &scope, backend)?;
        let value = backend.to_output(&raw_value)?;
        let value_text = backend.to_canonical_string(&raw_value)?;
        if !parse_number(&value_text).is_finite() {
            return Err(make_error(
                ErrorCode::NonFiniteResult,
                "Formula evaluation produced a non-finite result.",
                Some(details! { "value" => &value_text }),
            )
            .into());
        }
        let mut sorted: Vec<&String> = self.variables.iter().collect();
        js::sort_strings(&mut sorted);
        let mut canonical_inputs = Vec::with_capacity(sorted.len());
        for variable in sorted {
            let text = match scope.get(variable) {
                Some(value) => backend.to_input_text(value)?,
                None => {
                    return Err(make_error(
                        ErrorCode::MissingInput,
                        "Formula input is missing a required variable.",
                        Some(details! { "identifier" => variable }),
                    )
                    .into());
                }
            };
            canonical_inputs.push((variable.clone(), JsValue::from(text)));
        }
        // `auditText(rawValue)`, read when the object literal is built, after
        // the inputs.
        let audit_text = match backend.mode() {
            NumericMode::Number => canonical_round_trip_number(backend.to_number(&raw_value)?)?,
            NumericMode::Decimal => backend.to_canonical_string(&raw_value)?,
        };
        let options = &self.options;
        let number = |key: &str, value: f64| (key.to_owned(), JsValue::from(value));
        let canonical = canonical_json(&JsValue::object(vec![
            ("kind".to_owned(), JsValue::from("formulaEvaluation")),
            (
                "formulaFingerprint".to_owned(),
                JsValue::from(&self.formula_fingerprint),
            ),
            ("inputs".to_owned(), JsValue::object(canonical_inputs)),
            (
                "options".to_owned(),
                JsValue::object(vec![
                    (
                        "numericMode".to_owned(),
                        JsValue::from(options.numeric_mode.as_str()),
                    ),
                    (
                        "angleMode".to_owned(),
                        JsValue::from(options.angle_mode.as_str()),
                    ),
                    (
                        "decimalPrecision".to_owned(),
                        JsValue::from_usize(options.decimal_precision),
                    ),
                    number("maxExponentMagnitude", options.max_exponent_magnitude),
                    number("maxNumericInputLength", options.max_numeric_input_length),
                    number("maxSignificantDigits", options.max_significant_digits),
                    (
                        "optionsFingerprint".to_owned(),
                        JsValue::from(&self.options_fingerprint),
                    ),
                    (
                        "engineVersion".to_owned(),
                        JsValue::from(options.engine_version),
                    ),
                ]),
            ),
            ("value".to_owned(), JsValue::from(audit_text)),
        ]))?;
        let calculation_fingerprint = fingerprint_text_str(&canonical, "sha256");

        Ok(FormulaEvaluationResult {
            value,
            value_text,
            diagnostics: Vec::new(),
            variables: self.variables.clone(),
            normalized_formula: self.normalized_formula.clone(),
            normalized_ast: self.normalized_ast.clone(),
            formula_fingerprint: self.formula_fingerprint.clone(),
            calculation_fingerprint,
        })
    }
}

#[cfg(test)]
mod tests;
