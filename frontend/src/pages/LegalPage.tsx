import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';

interface LegalInfo {
  company_name: string;
  gstin: string;
  registered_address: string;
  grievance_officer: {
    name: string;
    email: string;
    phone: string;
    acknowledgement_sla: string;
    resolution_sla: string;
  };
  cancellation_policy: string;
  refund_timelines: string;
  privacy_notice: string;
  tax_note: string;
}

export function LegalPage() {
  const [info, setInfo] = useState<LegalInfo | null>(null);

  useEffect(() => {
    api.get<LegalInfo>('/legal').then(setInfo).catch(() => {});
  }, []);

  if (!info) return <div className="h-64 animate-pulse rounded-3xl bg-champagne/40" />;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-champagne/70 text-amberbrand">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <div>
          <h1 className="font-serif text-3xl font-bold text-chocolate">Legal, Privacy &amp; Compliance</h1>
          <p className="text-sm text-mocha">{info.company_name} • {info.registered_address}</p>
        </div>
      </div>

      <section className="rounded-3xl border border-softborder bg-white p-6 shadow-card space-y-2">
        <h2 className="font-serif text-xl font-bold text-chocolate">Grievance Officer (E-Commerce Rules, 2020)</h2>
        <p className="text-sm text-mocha">{info.grievance_officer.name}</p>
        <p className="text-xs text-mocha">Email: {info.grievance_officer.email} • Phone: {info.grievance_officer.phone}</p>
        <p className="text-xs text-mocha">
          Acknowledgement SLA: {info.grievance_officer.acknowledgement_sla} • Resolution SLA: {info.grievance_officer.resolution_sla}
        </p>
      </section>

      <section className="rounded-3xl border border-softborder bg-white p-6 shadow-card space-y-2">
        <h2 className="font-serif text-xl font-bold text-chocolate">Cancellation &amp; Refund Policy</h2>
        <p className="text-sm text-mocha">{info.cancellation_policy}</p>
        <p className="text-xs font-semibold text-amberbrand">{info.refund_timelines}</p>
      </section>

      <section className="rounded-3xl border border-softborder bg-white p-6 shadow-card space-y-2">
        <h2 className="font-serif text-xl font-bold text-chocolate">Privacy Notice (DPDP Act 2023)</h2>
        <p className="text-sm text-mocha">{info.privacy_notice}</p>
      </section>

      <section className="rounded-3xl border border-softborder bg-cardlight p-6 space-y-1">
        <h2 className="font-serif text-lg font-bold text-chocolate">Tax &amp; FSSAI Notice</h2>
        <p className="text-xs text-mocha">Platform GSTIN: {info.gstin}</p>
        <p className="text-xs text-mocha">{info.tax_note}</p>
      </section>
    </div>
  );
}

