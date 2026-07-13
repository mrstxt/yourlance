import { AtSign, ExternalLink, Layers3, MessageCircle, Send, UserRound } from "lucide-react";

import type { Lead } from "../lib/types";

type Props = {
  leads: Lead[];
};

export function LeadInbox({ leads }: Props) {
  return (
    <section className="panel lead-panel">
      <div className="panel-header">
        <div>
          <h2>Tushayotgan leadlar</h2>
          <p>Telegram guruhlardan olingan murojaatlar umumiy xabar sifatida</p>
        </div>
        <button className="icon-button" title="Yangi javob shabloni">
          <MessageCircle size={18} />
        </button>
      </div>

      <div className="lead-list">
        {!leads.length && (
          <div className="empty-state empty-state-tall">
            <strong>Hozircha lead yo'q</strong>
            <span>Telegram worker yoqilganda keywordga mos xabarlar shu yerga tushadi.</span>
          </div>
        )}
        {leads.map((lead) => (
          <article className="lead-card" key={lead.id}>
            <div className="lead-top">
              <div>
                <strong>{lead.sender_name}</strong>
                <span>{lead.sender_username ? `@${lead.sender_username}` : lead.source_chat_title}</span>
              </div>
              <mark>{lead.matched_keyword}</mark>
            </div>

            <div className="lead-meta-grid">
              <span>
                <UserRound size={15} />
                Full name: <strong>{lead.sender_name}</strong>
              </span>
              <span>
                <AtSign size={15} />
                Username: <strong>{lead.sender_username ? `@${lead.sender_username}` : "yo'q"}</strong>
              </span>
              <span>
                <Layers3 size={15} />
                Xizmat turi: <strong>{lead.matched_keyword}</strong>
              </span>
              <span>
                <MessageCircle size={15} />
                Mavzu: <strong>{makeSubject(lead.message_text, lead.matched_keyword)}</strong>
              </span>
            </div>

            <div className="source-row">
              <span>Guruh: {lead.source_chat_title}</span>
              {lead.source_chat_id && <code>{lead.source_chat_id}</code>}
              {lead.source_url && (
                <a href={lead.source_url} target="_blank" rel="noreferrer">
                  <ExternalLink size={14} />
                  Manba
                </a>
              )}
            </div>
            <p>{lead.message_text}</p>
            <div className="lead-actions">
              <span>{new Date(lead.detected_at).toLocaleString()}</span>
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

function makeSubject(text: string, keyword: string) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return keyword;
  return clean.length > 70 ? `${clean.slice(0, 70)}...` : clean;
}
