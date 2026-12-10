import { expect, test } from "vitest"

import TmcClient from "../src/index.ts"

test("defaults to the tmc.mooc.fi site", () => {
  expect(new TmcClient("id", "secret").api.oauthSite).toBe("https://tmc.mooc.fi")
})
