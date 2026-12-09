import type { TextElement } from "@mrp/core";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

export function TextWidget({ element }: { element: TextElement }) {
  if (element.contentType === "text/markdown") {
    return (
      <section className="mrp-markdown">
        <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml>
          {element.content}
        </ReactMarkdown>
      </section>
    );
  }

  return (
    <section>
      <p>{element.content}</p>
    </section>
  );
}
