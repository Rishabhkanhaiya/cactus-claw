# EU AI Act Compliance Milestones and Obligations for SaaS AI Providers (2025–2026)

**Sources:** Official European Commission AI Act portal and AI Act Service Desk; EUR-Lex Regulation (EU) 2024/1689 (the AI Act) and Regulation (EU) 2026/1744 (Digital Omnibus on AI).

---

## 1. Executive Summary

The EU AI Act applies progressively. For SaaS AI providers serving EU users, the most important 2025–2026 milestones are:

- **2 February 2025** — Prohibited AI practices and AI literacy obligations became enforceable.
- **2 August 2025** — Obligations for providers of General-Purpose AI (GPAI) models entered into force.
- **2 August 2026** — The majority of the AI Act became applicable; enforcement started; Article 50 transparency obligations became enforceable.
- **2 December 2026** — Two new prohibitions on non-consensual sexual deepfakes / child sexual abuse material apply; transitional deadline for legacy generative AI systems to comply with Article 50(2).
- **2 December 2027** — High-risk AI system obligations (Annex III) now apply (deferred from August 2026 by the Digital Omnibus).
- **2 August 2028** — High-risk AI embedded in regulated products (Annex I) applies.

The high-risk deadlines were deferred by **Regulation (EU) 2026/1744**, the *Digital Omnibus on AI*, published on 24 July 2026 and in force since 27 July 2026.

---

## 2. 2025–2026 Compliance Milestones

### 2.1 2 February 2025 — Prohibited Practices & AI Literacy

**What applies:**
- Chapter I (general provisions, definitions) and **Article 4 AI literacy** obligations.
- **Article 5 prohibited AI practices** (1–8) became enforceable.

**Obligations for SaaS AI providers:**
- **Article 4:** Providers and deployers must take measures to ensure a sufficient level of AI literacy among staff and persons dealing with AI systems on their behalf, taking into account technical knowledge, experience, education, training, context, and target groups.
- **Article 5:** SaaS providers may not place on the market, put into service, or use AI systems that:
  - Deploy subliminal, purposefully manipulative, or deceptive techniques to materially distort behaviour causing harm.
  - Exploit vulnerabilities of individuals or groups.
  - Engage in social scoring by public or private actors.
  - Assess or predict the risk of an individual committing criminal offences solely based on profiling or personality traits.
  - Scrape untargeted facial images from the internet or CCTV to create/expand facial recognition databases.
  - Use emotion recognition in workplaces or education institutions (with limited exceptions).
  - Use biometric categorisation to deduce sensitive/protected characteristics.
  - Use real-time remote biometric identification in publicly accessible spaces for law enforcement (narrow exceptions).

**Official sources:**
- EUR-Lex, Regulation (EU) 2024/1689, Articles 4 and 5: https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32024R1689
- European Commission, AI Act overview: https://digital-strategy.ec.europa.eu/en/policies/regulatory-framework-ai
- AI Act Service Desk, Article 5 summary: https://ai-act-service-desk.ec.europa.eu/en/ai-act/article-5?view=full

---

### 2.2 2 August 2025 — General-Purpose AI (GPAI) Model Obligations

**What applies:**
- Chapter V obligations for **providers of general-purpose AI models**.
- Governance framework must be in place (AI Board, Scientific Panel, Advisory Forum).
- Member States must designate competent authorities and adopt national penalty rules.

**Who is affected:**
- SaaS companies that **train and place their own GPAI model** on the EU market (e.g., own LLM, image/video generation model).
- Most SaaS companies using third-party models via API are **downstream providers/deployers**, not GPAI providers.

**Key obligations (Article 53):**
1. **Technical documentation** — Draw up and keep up-to-date documentation of the model, including training and testing processes and evaluation results (Annex XI), for the AI Office and national authorities on request.
2. **Information for downstream providers** — Provide documentation to providers integrating the GPAI model into their AI systems (Annex XII), including capabilities, limitations, intended use, and integration guidance.
3. **Copyright compliance policy** — Put in place a policy to comply with EU copyright law, in particular Directive (EU) 2019/790, including respecting opt-outs from text and data mining.
4. **Public summary of training content** — Draw up and make publicly available a sufficiently detailed summary of the content used to train the GPAI model; the AI Office published a template.

**Systemic-risk GPAI models (Article 55):**
- Models trained with total compute >10²⁵ FLOP are presumed to pose systemic risk.
- Extra obligations include:
  - Model evaluations, including adversarial testing.
  - Assess and mitigate systemic risks at Union level.
  - Track, document, and report serious incidents to the AI Office.
  - Ensure adequate cybersecurity protection.

**Legacy models:** Models placed on the EU market **before 2 August 2025** must comply by **2 August 2027**.

**Fines:** The Commission may fine GPAI providers under **Article 101** up to **€15 million or 3% of worldwide annual turnover** from 2 August 2026.

**Official sources:**
- EUR-Lex, Regulation (EU) 2024/1689, Chapter V (Articles 51–56): https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32024R1689
- AI Act Service Desk implementation timeline: https://ai-act-service-desk.ec.europa.eu/en/ai-act/eu-ai-act-implementation-timeline
- European Commission, GPAI model rules and supporting tools: https://digital-strategy.ec.europa.eu/en/policies/regulatory-framework-ai

---

### 2.3 2 August 2026 — General Application & Article 50 Transparency Obligations

**What applies:**
- The majority of the AI Act rules entered into force.
- **Article 50 transparency obligations** for providers and deployers of certain AI systems.
- **Enforcement begins** at national and EU level for applicable rules (prohibitions, GPAI models, transparency, AI literacy).
- **Measures in support of innovation** start to apply.

**Who is affected:**
- Virtually all SaaS AI providers with EU users, including those using chatbots, virtual assistants, generative AI, deepfakes, emotion recognition, or biometric categorisation.

**Article 50 transparency obligations:**

| AI system type | Provider obligation | Deployer obligation |
|----------------|---------------------|---------------------|
| AI systems interacting directly with natural persons (chatbots, AI agents) | Design the system so individuals are explicitly informed they are interacting with AI, unless obvious from context | — |
| AI systems generating or manipulating synthetic audio, image, video, or text content | Mark outputs in a machine-readable way and enable detection of AI-generated/manipulated content | — |
| Emotion recognition or biometric categorisation systems | — | Inform individuals exposed to these systems |
| Deepfakes | — | Disclose that content is AI-generated/manipulated |
| AI-generated text published to inform public on matters of public interest without human editorial control | — | Disclose artificial origin |

**Legacy generative systems:** Systems already placed on the market before 2 August 2026 have until **2 December 2026** to comply with Article 50(2) (machine-readable marking).

**Official sources:**
- European Commission, Guidelines on transparency obligations for providers and deployers of AI systems: https://digital-strategy.ec.europa.eu/en/policies/guidelines-ai-transparency-obligations
- European Commission, FAQs on Guidelines and Code of Practice on transparent AI systems: https://digital-strategy.ec.europa.eu/en/faqs/guidelines-and-code-practice-transparent-ai-systems
- EUR-Lex, Regulation (EU) 2024/1689, Article 50: https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32024R1689

---

### 2.4 2 December 2026 — Additional Prohibitions & Legacy Transition

**What applies:**
- **Two new prohibited AI practices** under Article 5 (added by the Digital Omnibus) become enforceable:
  1. AI systems that generate or manipulate realistic images, videos, audio, or similar material of identifiable natural persons’ intimate parts or their engagement in sexually explicit activities **without appropriate consent** (so-called “nudifier”/deepfake pornography apps).
  2. AI systems that generate or manipulate **child sexual abuse material (CSAM)** or performances.
- **Transitional deadline** for certain providers of AI systems generating synthetic content (including GPAI systems) already placed on the market before 2 August 2026 to comply with Article 50(2) machine-readable marking.

**Official sources:**
- EUR-Lex, Regulation (EU) 2026/1744 (Digital Omnibus on AI): https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32026R1744
- AI Act Service Desk implementation timeline: https://ai-act-service-desk.ec.europa.eu/en/ai-act/eu-ai-act-implementation-timeline

---

## 3. High-Risk AI Systems — Deferred Deadlines

The Digital Omnibus amended the AI Act to defer high-risk obligations. SaaS providers in areas such as HR/recruitment, education, credit scoring, essential services, biometric identification, and other Annex III areas now have more time.

| Category | New deadline | Original deadline |
|----------|--------------|-------------------|
| Standalone high-risk AI systems listed in **Annex III** (e.g., HR, education, credit scoring, essential services) | **2 December 2027** | 2 August 2026 |
| High-risk AI embedded in regulated products covered by **Annex I** (e.g., medical devices, machinery, toys, vehicles) | **2 August 2028** | 2 August 2027 |

**Key high-risk provider obligations (Articles 9–15, 16–21, 43, 47–49, 71–73):**
- Risk management system (Article 9).
- Data and data governance (Article 10).
- Technical documentation (Article 11, Annex IV).
- Automatic record-keeping/logging (Article 12; deployers keep logs for at least 6 months).
- Transparency and provision of information to deployers (Article 13).
- Human oversight (Article 14).
- Accuracy, robustness, and cybersecurity (Article 15).
- Quality management system (Article 17).
- Conformity assessment and EU declaration of conformity, CE marking (Articles 43, 47–48).
- Registration in the EU database for high-risk AI systems (Article 71).
- Post-market monitoring and reporting of serious incidents (Articles 72–73).

**Official sources:**
- EUR-Lex, Regulation (EU) 2024/1689, Chapter III: https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32024R1689
- EUR-Lex, Regulation (EU) 2026/1744 (Digital Omnibus): https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32026R1744

---

## 4. Penalties and Enforcement

| Violation | Maximum fine | Legal basis |
|-----------|--------------|-------------|
| Prohibited AI practices (Article 5) | **€35 million or 7%** of worldwide annual turnover, whichever is higher | Article 99(3) |
| Other AI Act obligations (provider, deployer, importer, distributor, authorised representative, transparency duties) | **€15 million or 3%** of worldwide annual turnover | Article 99(4) |
| Incorrect, incomplete, or misleading information to authorities | **€7.5 million or 1%** of worldwide annual turnover | Article 99(5) |
| GPAI model provider violations | **€15 million or 3%** of worldwide annual turnover | Article 101 |
| Continuing non-compliance / periodic penalty payments | Up to **5% of average daily worldwide turnover** per day | Article 75c |

- SMEs and start-ups generally face the **lower** of the fixed or percentage amount.
- The **AI Office** enforces GPAI model rules.
- **National market surveillance authorities** enforce AI system rules (prohibitions, high-risk, transparency, AI literacy).
- The **European Data Protection Supervisor (EDPS)** enforces against EU institutions.

**Official sources:**
- EUR-Lex, Regulation (EU) 2024/1689, Articles 99 and 101: https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32024R1689

---

## 5. Practical Action Checklist for SaaS AI Providers (2025–2026)

1. **Classify every AI feature:** prohibited, high-risk, limited-risk/transparency, minimal-risk.
2. **AI literacy programme:** Train staff who develop, deploy, sell, or operate AI systems (Article 4).
3. **Audit prohibited practices:** Ensure no Article 5 banned uses are in your product roadmap; remove or redesign any emotion recognition/biometric categorisation used in workplaces/education.
4. **GPAI model assessment:** Determine whether you are a GPAI model provider (own foundation model) or a downstream deployer. If a provider, have Article 53 documentation, copyright policy, and public training summary ready.
5. **Article 50 transparency:**
   - Disclose AI interaction in chatbots/AI agents.
   - Implement machine-readable marking for synthetic content.
   - If using emotion recognition/biometric categorisation/deepfakes, ensure deployer-side disclosures.
6. **Vendor due diligence:** Maintain documentation from model/API providers in your vendor file.
7. **Prepare for high-risk compliance (if applicable):** Use the deferral period to build risk management, data governance, logging, human oversight, and QMS capabilities for Annex III systems by 2 December 2027.
8. **Monitor guidance:** Track AI Act Service Desk, AI Office guidelines, and harmonised standards.

---

## 6. Reference Links

- EUR-Lex — Regulation (EU) 2024/1689 (AI Act): https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32024R1689
- EUR-Lex — Regulation (EU) 2026/1744 (Digital Omnibus on AI): https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:32026R1744
- European Commission — AI Act overview: https://digital-strategy.ec.europa.eu/en/policies/regulatory-framework-ai
- AI Act Service Desk — Implementation timeline: https://ai-act-service-desk.ec.europa.eu/en/ai-act/eu-ai-act-implementation-timeline
- AI Act Service Desk — Article 5 prohibited practices: https://ai-act-service-desk.ec.europa.eu/en/ai-act/article-5?view=full
- European Commission — Guidelines on transparency obligations (Article 50): https://digital-strategy.ec.europa.eu/en/policies/guidelines-ai-transparency-obligations
- European Commission — FAQs on transparency Code of Practice: https://digital-strategy.ec.europa.eu/en/faqs/guidelines-and-code-practice-transparent-ai-systems

---

*This summary is for informational purposes and does not constitute legal advice. SaaS providers should conduct a legal review of their specific AI use cases and consult qualified counsel.*
