import { MessageCircle, Send } from "lucide-react";

import type { Lead } from "../lib/types";

type Props = {
  leads: Lead[];
};

export function LeadInbox({ leads }: Props) {
  return (
    <section className="panel lead-panel">
      <div className="panel-header">
        <div>
          <h2>Lead Inbox</h2>
          <p>Telegramdan topilgan potensial buyurtmalar</p>
        </div>
        <button className="icon-button" title="Yangi javob shabloni">
          <MessageCircle size={18} />
        </button>
      </div>

      <div className="lead-list">
        {leads.map((lead) => (
          <article className="lead-card" key={lead.id}>
            <div className="lead-top">
              <div>
                <strong>{lead.sender_name}</strong>
                <span>{lead.sender_username ? `@${lead.sender_username}` : lead.source_chat_title}</span>
              </div>
              <mark>{lead.matched_keyword}</mark>
            </div>
            <p>{lead.message_text}</p>
            <div className="lead-actions">
              <span>${lead.estimated_budget ?? "0"} taxmin</span>
              <button>
                <Send size={16} />
                Javob
              </button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

