import { statusGuardsSql } from "../src/status-guard-sql";
import { STATUS_GUARDED_COLUMNS } from "../src/status-machines";

console.log(statusGuardsSql(STATUS_GUARDED_COLUMNS));
