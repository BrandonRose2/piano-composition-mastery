import { describe, expect, it } from "vitest";
import { buildScribdCookieHeader, parseScribdLink, titleFromSlug } from "./scribdImport";

describe("parseScribdLink", () => {
  it("reads Scribd's share text", () => {
    const link = parseScribdLink("I'm reading Chopin Op 25 Etudes on Scribd. Check it out: https://www.scribd.com/document/656434984");
    expect(link).toEqual({ docId: "656434984", slug: null, url: "https://www.scribd.com/document/656434984" });
  });
  it("keeps the slug when present", () => {
    expect(parseScribdLink("https://www.scribd.com/document/123/chopin-op-25?x=1")?.slug).toBe("chopin-op-25");
  });
  it("handles /doc/ and language prefixes", () => {
    expect(parseScribdLink("scribd.com/doc/42")?.docId).toBe("42");
    expect(parseScribdLink("https://www.scribd.com/fr/document/77/x")?.docId).toBe("77");
  });
  it("rejects non-Scribd text", () => {
    expect(parseScribdLink("https://imslp.org/wiki/Etudes")).toBeNull();
  });
});

describe("buildScribdCookieHeader", () => {
  it("wraps a bare session value", () => expect(buildScribdCookieHeader("abc")).toBe("_scribd_session=abc"));
  it("passes a full cookie header through", () => expect(buildScribdCookieHeader(" a=1; b=2 ")).toBe("a=1; b=2"));
  it("is empty when unset", () => expect(buildScribdCookieHeader("")).toBe(""));
});

describe("titleFromSlug", () => {
  it("title-cases slugs", () => expect(titleFromSlug("chopin-op-25-etudes")).toBe("Chopin Op 25 Etudes"));
});
