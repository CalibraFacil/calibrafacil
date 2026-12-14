import {
  isAllowedScriptComment,
  isCommentExemptPath,
} from "../lib/comment-directives.ts";
import {
  normalizedFilename,
  type RuleContext,
  type RuleModule,
} from "../lib/rule-support.ts";

const MESSAGE =
  "No comments: explain in names, commit messages, PR descriptions and the docs. Only toolchain directives stay (packages/oxlint-plugin-calibra/src/lib/comment-directives.ts), without a reason after them. `node scripts/strip-comments.mjs <file>` removes them.";

const rule: RuleModule = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow comments other than the toolchain directives the build needs.",
    },
  },
  create(context: RuleContext) {
    if (isCommentExemptPath(normalizedFilename(context))) return {};
    return {
      Program() {
        const comments = context.sourceCode.getAllComments?.() ?? [];
        for (const comment of comments) {
          if (comment.type === "Shebang") continue;
          if (isAllowedScriptComment(comment.type, comment.value)) continue;
          context.report({ node: comment, message: MESSAGE });
        }
      },
    };
  },
};

export default rule;
