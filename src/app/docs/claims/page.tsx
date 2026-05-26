import { TopBar } from "@/components/TopBar";
import { ClaimBanner } from "@/components/ClaimBanner";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/Card";

export default function ClaimsPage() {
  return (
    <div>
      <TopBar />
      <main className="max-w-3xl mx-auto px-6 py-10 space-y-6">
        <h1 className="text-2xl font-semibold text-fg">JACOBI Claims Policy</h1>
        <ClaimBanner tone="case" />

        <Card>
          <CardHeader>
            <CardTitle>What JACOBI does claim</CardTitle>
          </CardHeader>
          <CardBody className="text-sm text-fg-muted space-y-2 leading-relaxed">
            <p>JACOBI documents observed public-web <strong className="text-fg">price differentials</strong> under controlled probe conditions.</p>
            <p>Each observation is paired with preserved artefacts: raw markdown/HTML, screenshots (or placeholders), SHA-256 hashes, capture timestamps, probe identity metadata, and the Bright Data tool that serviced the call.</p>
            <p>Findings are reported in conservative tiers:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li><strong className="text-fg">Synthetic</strong> — pipeline validation on a positive-control target.</li>
              <li><strong className="text-fg">Exploratory</strong> — one fast run with controls.</li>
              <li><strong className="text-fg">Repeated</strong> — multiple replicate blocks under randomisation.</li>
              <li><strong className="text-fg">Inconclusive</strong> — insufficient successful observations.</li>
            </ul>
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>What JACOBI does NOT claim</CardTitle>
          </CardHeader>
          <CardBody className="text-sm text-fg-muted space-y-2 leading-relaxed">
            <ul className="list-disc pl-5 space-y-1">
              <li>No claim of <strong className="text-fg">illegal discrimination</strong>.</li>
              <li>No claim that any company "charges X users more".</li>
              <li>No claim that an algorithm has been reverse-engineered.</li>
              <li>No claim of statistical significance without replicated audit-grade evidence.</li>
            </ul>
            <p>Legal conclusions require analysis outside JACOBI&apos;s scope. JACOBI produces the evidence layer that a regulator, consumer-protection group, compliance team, or procurement auditor can review further.</p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Alternative explanations always disclosed</CardTitle>
          </CardHeader>
          <CardBody className="text-sm text-fg-muted leading-relaxed">
            Every finding card and every case file lists the alternative explanations that could account
            for an observed differential: inventory changes, taxes/fees, currency conversion, caching,
            A/B testing, parser error, anti-bot behaviour, page changes, locale formatting, membership state.
          </CardBody>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Public-web-only rule</CardTitle>
          </CardHeader>
          <CardBody className="text-sm text-fg-muted leading-relaxed">
            JACOBI only collects public web content. It does not submit payments, scrape behind logins with third-party credentials, collect personal data, or circumvent access controls.
          </CardBody>
        </Card>
      </main>
    </div>
  );
}
