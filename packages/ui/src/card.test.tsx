import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, expectTypeOf, it } from "vitest";

import { Card } from "./card.js";

describe("Card", () => {
  it("links to href with the tracking query, opening safely in a new tab", () => {
    const html = renderToStaticMarkup(
      <Card href="https://turborepo.dev/docs" title="Docs">
        Read the docs
      </Card>,
    );

    expect(html).toContain(
      'href="https://turborepo.dev/docs?utm_source=create-turbo&amp;utm_medium=basic&amp;utm_campaign=create-turbo"',
    );
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('target="_blank"');
  });

  it("requires href and title, and keeps className optional", () => {
    type Props = Parameters<typeof Card>[0];
    expectTypeOf<Props["href"]>().toEqualTypeOf<string>();
    expectTypeOf<Props["title"]>().toEqualTypeOf<string>();
    expectTypeOf<Props["className"]>().toEqualTypeOf<string | undefined>();
  });
});
