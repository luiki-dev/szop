// What is tested: the default values of the limits (limits.ts).
//
// Cases:
// - has the spec's defaults

import { expect, it } from "vitest";
import { defaultLimits } from "./limits.ts";

// The values of the PH-39 spec, 2.1. How LIMITS changes them is in
// config.test.ts.
it("has the spec's defaults", () => {
  expect(defaultLimits).toEqual({
    guestsPerIp: { max: 10, seconds: 3600 },
    registrationsPerIp: { max: 5, seconds: 3600 },
    registrationsPerEmail: { max: 3, seconds: 3600 },
    resendsPerIp: { max: 5, seconds: 3600 },
    resendsPerEmail: { max: 3, seconds: 3600 },
    loginsPerIp: { max: 10, seconds: 900 },
    passwordFailuresPerEmail: { max: 10, seconds: 900 },
    requests: { max: 300, seconds: 60 },
    emails: { max: 150, seconds: 86400 },
    invitationsPerAccount: { max: 20, seconds: 86400 },
    invitationEmails: { max: 100, seconds: 86400 },
    peoplePerList: 20,
    lists: 200,
    templates: 100,
    categoryOrders: 100,
    itemsPerList: 500,
    products: 2000,
    categories: 300,
    units: 50,
    contacts: 200,
  });
});
