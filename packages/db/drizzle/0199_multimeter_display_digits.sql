UPDATE "asset_type"
SET "definition" = (
	SELECT jsonb_agg(
		CASE
			WHEN field.value->>'key' = 'displayDigits'
				THEN jsonb_set(field.value, '{options}', '["3½", "3¾", "4½", "4¾", "5½", "6½", "7½"]'::jsonb)
			ELSE field.value
		END
		ORDER BY field.position
	)
	FROM jsonb_array_elements("asset_type"."definition") WITH ORDINALITY AS field(value, position)
),
"updated_at" = now()
WHERE "slug" = 'multimetro-digital';
