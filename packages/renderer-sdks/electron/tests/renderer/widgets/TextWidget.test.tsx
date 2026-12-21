import assert from "node:assert/strict";
import test from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { TextElement } from "@mrp/core";
import { TextWidget } from "../../../src/renderer/widgets/TextWidget.js";

function render(element: TextElement): string {
  return renderToStaticMarkup(<TextWidget element={element} />);
}

test("renders text/plain content without interpreting Markdown", () => {
  const markup = render({
    id: "plain-text",
    type: "text",
    content: "**literal text**",
    contentType: "text/plain",
  });

  assert.match(markup, /\*\*literal text\*\*/);
  assert.doesNotMatch(markup, /<strong>/);
});

test("renders text/markdown formatting while skipping raw HTML", () => {
  const markup = render({
    id: "markdown-text",
    type: "text",
    content: "**formatted text** <script>alert('unsafe')</script>",
    contentType: "text/markdown",
  });

  assert.match(markup, /<strong>formatted text<\/strong>/);
  assert.doesNotMatch(markup, /<script>/);
  assert.match(markup, /alert\(&#x27;unsafe&#x27;\)/);
});
