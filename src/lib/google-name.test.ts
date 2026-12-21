import { describe, expect, it } from "vitest";
import { nameFromGoogle } from "./google-name";

describe("nameFromGoogle", () => {
  it("uses the given and family names from Google", () => {
    expect(nameFromGoogle({ given_name: "Arman", family_name: "Khan", name: "Someone Else" }, "x@novatr.com")).toEqual({ firstName: "Arman", lastName: "Khan" });
  });
  it("falls back to the full name, then the email address", () => {
    expect(nameFromGoogle({ name: "Riya  de Souza" }, "x@novatr.com")).toEqual({ firstName: "Riya", lastName: "de Souza" });
    expect(nameFromGoogle({}, "arman.khan@novatr.com")).toEqual({ firstName: "Arman", lastName: "Khan" });
    expect(nameFromGoogle({ given_name: 5 }, "sales@novatr.com")).toEqual({ firstName: "Sales", lastName: "" });
  });
});
