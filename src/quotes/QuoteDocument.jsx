// Teklif belgesinin sabit G.codes şablonu. Hem müşteri sayfası hem panel önizlemesi bunu kullanır.
// Koyu tema sınıfı (dark:) bilerek yok: teklif her zaman açık zeminde ve yazdırılabilir görünür.
import React from "react";
import { KIND_LABELS, KIND_SUFFIX, RichText, formatDateTime, formatDay, formatMoney } from "./format";

const has = (value) => (Array.isArray(value) ? value.length > 0 : Boolean(value && String(value).trim()));

function Logo() {
  return (
    <div className="flex items-center gap-2">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 1200" className="h-9 w-9" aria-hidden="true">
        <path
          fill="#1e87b4"
          d="M1003.8514,173.174C905.3471,82.2173,775.2055,26.8712,632.4968,26.8712c-307.37,0-556.5426,256.6343-556.5426,573.2091,0,261.247,169.6977,481.65,401.7474,550.7183Z"
        />
        <polygon fill="#82a1aa" points="1124.046 1173.129 609.642 1173.129 893.395 651.922 1124.042 651.922 1124.046 1173.129" />
      </svg>
      <span className="text-xl font-semibold text-brand-charcoal">
        G<span className="text-brand">.</span>codes
      </span>
    </div>
  );
}

function Section({ title, children }) {
  return (
    <section className="mt-10">
      <h2 className="mb-4 break-after-avoid border-b-2 border-brand pb-2 text-lg font-bold text-brand-ink">{title}</h2>
      {children}
    </section>
  );
}

function Bullets({ items }) {
  return (
    <ul className="space-y-1.5 break-inside-avoid">
      {items.map((item, index) => (
        <li key={index} className="flex gap-2">
          <span aria-hidden="true" className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
          <RichText text={item} />
        </li>
      ))}
    </ul>
  );
}

function SubSections({ sections }) {
  return (
    <div className="space-y-4">
      {sections.map((section, index) => (
        <div key={index} className="break-inside-avoid">
          <h4 className="mb-1.5 font-semibold text-[#111827]">{section.title}</h4>
          {has(section.items) && <Bullets items={section.items} />}
        </div>
      ))}
    </div>
  );
}

function PackageCard({ pkg, currency, selected, dimmed }) {
  return (
    <article
      className={`break-inside-avoid rounded-xl border p-5 ${
        selected ? "border-brand bg-brand-mist ring-2 ring-brand" : "border-[#d1d5db] bg-white"
      } ${dimmed ? "opacity-60" : ""}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-bold text-[#111827]">{pkg.name}</h3>
          <p className="text-xs uppercase tracking-wide text-brand-charcoal">{KIND_LABELS[pkg.kind]}</p>
        </div>
        <p className="text-2xl font-bold text-brand-deep">
          {formatMoney(pkg.price, currency)}
          <span className="text-sm font-normal text-brand-charcoal">{KIND_SUFFIX[pkg.kind]}</span>
        </p>
      </div>
      {selected && <p className="mt-2 text-sm font-semibold text-brand-ink">✓ Kabul edilen paket</p>}
      {has(pkg.description) && <RichText as="p" text={pkg.description} className="mt-3 whitespace-pre-line" />}
      {has(pkg.sections) && (
        <div className="mt-4">
          <SubSections sections={pkg.sections} />
        </div>
      )}
    </article>
  );
}

/**
 * @param data        teklif içeriği (quote.schema.json)
 * @param number      teklif numarası (GC-2026-001)
 * @param acceptance  { acceptedAt, name, packageId } | null
 */
export default function QuoteDocument({ data, number, acceptance = null }) {
  const { client = {}, provider = {}, timeline = {} } = data;
  const currency = data.currency || "TRY";
  const alternatives = Boolean(data.packagesAreAlternatives) && data.packages.length > 1;

  return (
    <div className="quote-document mx-auto max-w-4xl bg-white px-6 py-10 text-[15px] leading-relaxed text-[#374151] [print-color-adjust:exact] sm:px-12 print:max-w-none print:px-0 print:py-0">
      <header className="flex flex-wrap items-start justify-between gap-6 border-b border-[#e5e7eb] pb-6">
        <Logo />
        <dl className="grid grid-cols-[auto_auto] gap-x-4 gap-y-0.5 text-sm">
          {number && (
            <>
              <dt className="text-brand-charcoal">Teklif no</dt>
              <dd className="font-semibold text-[#111827]">{number}</dd>
            </>
          )}
          <dt className="text-brand-charcoal">Tarih</dt>
          <dd>{formatDay(data.date)}</dd>
          <dt className="text-brand-charcoal">Geçerlilik</dt>
          <dd>{formatDay(data.validUntil)} tarihine kadar</dd>
        </dl>
      </header>

      <div className="mt-8">
        <p className="text-sm font-semibold uppercase tracking-wider text-brand">Fiyat teklifi</p>
        <h1 className="mt-1 text-3xl font-bold leading-tight text-[#111827] sm:text-4xl">{data.title}</h1>
      </div>

      <div className="mt-6 rounded-xl bg-brand-paper p-5">
        <p className="text-xs uppercase tracking-wide text-brand-charcoal">Hazırlanan</p>
        <p className="text-lg font-semibold text-[#111827]">{client.name}</p>
        <p className="text-sm">
          {[client.contactName, client.email, client.phone, client.website].filter(Boolean).join(" · ")}
        </p>
        {has(client.about) && <RichText as="p" text={client.about} className="mt-3 whitespace-pre-line text-sm" />}
      </div>

      {acceptance && (
        <div className="mt-6 rounded-xl border-2 border-brand bg-brand-mist p-4 text-brand-ink">
          <p className="font-semibold">
            Bu teklif {formatDateTime(acceptance.acceptedAt)} tarihinde {acceptance.name} tarafından kabul edildi.
          </p>
        </div>
      )}

      {has(data.intro) && <RichText as="p" text={data.intro} className="mt-8 whitespace-pre-line" />}

      <Section title={alternatives ? "Paket seçenekleri" : data.packages.length > 1 ? "Paketler" : "Kapsam ve fiyat"}>
        {alternatives && (
          <p className="mb-4 text-sm text-brand-charcoal">Aşağıdaki paketler alternatiftir; ihtiyacınıza uygun olanı seçebilirsiniz.</p>
        )}
        <div className="space-y-5">
          {data.packages.map((pkg) => (
            <PackageCard
              key={pkg.id}
              pkg={pkg}
              currency={currency}
              selected={Boolean(acceptance?.packageId) && acceptance.packageId === pkg.id}
              dimmed={Boolean(acceptance?.packageId) && acceptance.packageId !== pkg.id}
            />
          ))}
        </div>
        {has(data.vatNote) && <p className="mt-3 text-sm italic text-brand-charcoal">{data.vatNote}</p>}
      </Section>

      {has(data.extras) && (
        <Section title="İsteğe bağlı ek hizmetler">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#d1d5db] text-brand-charcoal">
              <tr>
                <th className="py-2 pr-3 font-semibold">Hizmet</th>
                <th className="py-2 text-right font-semibold">Fiyat</th>
              </tr>
            </thead>
            <tbody>
              {data.extras.map((extra, index) => (
                <tr key={index} className="break-inside-avoid border-b border-[#f3f4f6] align-top">
                  <td className="py-2 pr-3">
                    <span className="font-medium text-[#111827]">{extra.name}</span>
                    {has(extra.note) && <span className="block text-brand-charcoal">{extra.note}</span>}
                  </td>
                  <td className="whitespace-nowrap py-2 text-right font-semibold text-[#111827]">
                    {formatMoney(extra.price, currency)}
                    {has(extra.unit) && <span className="font-normal text-brand-charcoal"> / {extra.unit}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Section>
      )}

      {(has(timeline.steps) || has(timeline.intro)) && (
        <Section title="Proje süreci">
          {has(timeline.intro) && <RichText as="p" text={timeline.intro} className="mb-4 whitespace-pre-line" />}
          {has(timeline.steps) && (
            <ol className="space-y-3">
              {timeline.steps.map((step, index) => (
                <li key={index} className="flex break-inside-avoid gap-4">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-deep text-sm font-bold text-white">
                    {index + 1}
                  </span>
                  <div className="flex-1">
                    <p className="font-semibold text-[#111827]">
                      {step.phase}
                      {has(step.duration) && <span className="ml-2 font-normal text-brand-charcoal">· {step.duration}</span>}
                    </p>
                    {has(step.description) && <p className="text-sm">{step.description}</p>}
                  </div>
                </li>
              ))}
            </ol>
          )}
          {has(timeline.total) && <p className="mt-4 font-semibold text-brand-ink">{timeline.total}</p>}
        </Section>
      )}

      {has(data.payment) && (
        <Section title="Ödeme koşulları">
          <Bullets items={data.payment} />
        </Section>
      )}

      {(has(data.warranty) || has(data.warrantyNote)) && (
        <Section title="Garanti ve destek">
          {has(data.warranty) && <SubSections sections={data.warranty} />}
          {has(data.warrantyNote) && <RichText as="p" text={data.warrantyNote} className="mt-4 whitespace-pre-line text-sm" />}
        </Section>
      )}

      {has(data.terms) && (
        <Section title="Genel koşullar">
          <Bullets items={data.terms} />
        </Section>
      )}

      {has(data.whyUs) && (
        <Section title="Neden G.codes?">
          <Bullets items={data.whyUs} />
        </Section>
      )}

      <footer className="mt-12 break-inside-avoid border-t border-[#e5e7eb] pt-6 text-sm">
        <p className="font-semibold text-[#111827]">{provider.name}</p>
        <p>{[provider.email, provider.phone, provider.web?.replace(/^https?:\/\//, "")].filter(Boolean).join(" · ")}</p>
      </footer>
    </div>
  );
}
