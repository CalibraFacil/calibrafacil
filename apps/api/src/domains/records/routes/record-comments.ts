import { recordCommentEndpoints } from "@calibra-facil/contracts";

import { mount } from "../../../lib/endpoint-mount";
import { orgDb } from "../../../lib/org-db";
import { withOrg } from "../../../lib/org-context";
import {
  type AuthVariables,
  requireLabProtected,
  requireOrgType,
} from "../../../middleware/permission";
import { requestActor } from "../../../middleware/request-actor";
import { createRouter } from "../../../server/router";
import {
  addRecordComment,
  assertCanComment,
  findCommentableRecord,
  listRecordComments,
} from "../record-comments";

const PREFIX = "/api/records";

export const recordCommentsRouter = createRouter<{
  Variables: AuthVariables;
}>();

const guards = [...requireLabProtected, requireOrgType("LAB")];

mount(
  recordCommentsRouter,
  PREFIX,
  recordCommentEndpoints.list,
  guards,
  async (c, { params }) => {
    const member = c.get("member");
    assertCanComment(member, params.recordType);
    const data = await orgDb(member.organizationId).transaction(async (o) => {
      await findCommentableRecord(
        o,
        member,
        params.recordType,
        params.recordId,
      );
      return listRecordComments(o, params.recordType, params.recordId);
    });
    return { data };
  },
);

mount(
  recordCommentsRouter,
  PREFIX,
  recordCommentEndpoints.create,
  guards,
  async (c, { params, body }) => {
    const member = c.get("member");
    assertCanComment(member, params.recordType);
    const comment = await withOrg(
      member.organizationId,
      requestActor(c),
      (ctx) =>
        addRecordComment(
          ctx,
          member,
          params.recordType,
          params.recordId,
          body.body,
        ),
    );
    return { comment };
  },
);
