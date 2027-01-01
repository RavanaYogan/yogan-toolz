import type { ReactNode } from "react";

import type { Question } from "@/lib/hubCopy";

/** A heading on the left, questions that fold open on the right. */
export default function Questions({
  title,
  lead,
  questions,
  paper = true,
}: {
  title: string;
  lead?: ReactNode;
  questions: Question[];
  paper?: boolean;
}) {
  return (
    <section className={paper ? "band band-paper" : "band"}>
      <div className="wrap band-split">
        <div>
          <h2>{title}</h2>
          {lead && <p className="band-lead">{lead}</p>}
        </div>
        <div>
          {questions.map(({ question, answer }, index) => (
            <details key={question} className="fold" open={index === 0}>
              <summary>{question}</summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
