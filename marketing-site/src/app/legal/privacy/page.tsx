export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-3xl space-y-8 px-6 py-16 text-[#14171A]">
      <header className="space-y-4">
        <h1 className="text-4xl font-semibold">CactusClaw Privacy Policy</h1>
        <p>This policy explains how CactusClaw handles information when you use the desktop app, the customer portal, and optional connectors.</p>
      </header>
      <section className="space-y-3">
        <h2 className="text-2xl font-semibold">Account and service information</h2>
        <p>We use your account and sign-in information to provide access to CactusClaw. We use usage records such as model names, token counts, timestamps, and credit costs to meter service use and enforce plan limits. If you purchase a subscription, Stripe processes payment details and we use subscription and invoice records to manage billing.</p>
      </section>
      <section className="space-y-3">
        <h2 className="text-2xl font-semibold">Tasks and AI providers</h2>
        <p>When you run a task, CactusClaw sends the task request and relevant context to the model used for that task. Relevant context can include parts of a file or data retrieved from a connector. Requests using CactusClaw-managed models pass through the CactusClaw service. For other models, the connection depends on your configuration.</p>
      </section>
      <section className="space-y-3">
        <h2 className="text-2xl font-semibold">Google Workspace data</h2>
        <p>Connecting Google Workspace is optional. The current integration requests read access for the service you connect. It can search and read Drive files, read Docs, Sheets, and Slides, and list Calendar events. Google presents the requested permissions during sign-in.</p>
        <p>CactusClaw uses retrieved Google data to carry out tasks you request. When a task uses an AI model, relevant connector results can be included in the request to that model. The desktop app stores connector authorization information to maintain the connection. Retrieved information can appear in local chat history and in outputs you save.</p>
        <p>Disconnect the connector in CactusClaw and revoke access in your <a className="underline" href="https://myaccount.google.com/connections">Google Account connections</a> to stop future access. To remove copies already saved in chat history or exported files, delete those copies separately.</p>
      </section>
      <section className="space-y-3">
        <h2 className="text-2xl font-semibold">Your choices and privacy inquiries</h2>
        <p>Use the <a className="underline" href="/portal">customer portal</a> to export your CactusClaw account data or request account deletion. For privacy questions or help with access, correction, or deletion, email <a className="underline" href="mailto:contact@treliotech.com">contact@treliotech.com</a>.</p>
      </section>
    </main>
  );
}
