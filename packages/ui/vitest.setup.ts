import { cleanup, configure } from "@testing-library/react";
import { afterEach } from "vitest";
import { i18n } from "@lingui/core";

configure({ asyncUtilTimeout: 5_000 });

afterEach(cleanup);

i18n.loadAndActivate({ locale: "pt-BR", messages: {} });
