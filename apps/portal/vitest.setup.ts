import { configure } from "@testing-library/react";
import { i18n } from "@lingui/core";

configure({ asyncUtilTimeout: 5_000 });

i18n.loadAndActivate({ locale: "pt-BR", messages: {} });
