'use client'

import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Playball } from 'next/font/google'
import Link from 'next/link'
import Image from 'next/image'
import { agency } from '@/lib/invoice'
import {
  DEFAULT_REVIEW_URL,
  formatLongDate,
  formatSealDate,
  newSettlementDraft,
  normalizeReviewUrl,
  validateSettlement,
  type SettlementDraft,
} from '@/lib/settlement'
import baseStyles from './InvoiceGenerator.module.css'
import styles from './SettlementGenerator.module.css'

const brandScript = Playball({
  subsets: ['latin'],
  weight: '400',
  variable: '--font-brand-script',
  display: 'swap',
})

type GeneratedDocument = { file: File; previews: string[]; url: string }

function StarIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2.4l2.92 5.92 6.53.95-4.72 4.6 1.11 6.5L12 17.3l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.4z" />
    </svg>
  )
}

export default function SettlementGenerator({ initialDraft }: { initialDraft: SettlementDraft }) {
  const [draft, setDraft] = useState(initialDraft)
  const [generated, setGenerated] = useState<GeneratedDocument | null>(null)
  const [busy, setBusy] = useState(false)
  const [sharing, setSharing] = useState(false)
  const hydrated = useSyncExternalStore(
    () => () => undefined,
    () => true,
    () => false,
  )
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const previewRef = useRef<HTMLElement>(null)
  const pdfRef = useRef<HTMLAnchorElement>(null)

  useEffect(() => {
    if (!generated) return
    return () => URL.revokeObjectURL(generated.url)
  }, [generated])

  function update<K extends keyof SettlementDraft>(key: K, value: SettlementDraft[K]) {
    setDraft(previous => ({ ...previous, [key]: value }))
    setGenerated(null)
    setError('')
    setMessage('')
  }

  async function generate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft || busy) return
    const validation = validateSettlement(draft)
    if (validation) { setError(validation); return }
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const { generateSettlementPdf } = await import('@/lib/settlement-pdf')
      const result = await generateSettlementPdf(draft, brandScript.style.fontFamily)
      setGenerated({ ...result, url: URL.createObjectURL(result.file) })
      setMessage('PDF ready. Check the preview, then share or download.')
      requestAnimationFrame(() => previewRef.current?.focus())
    } catch (cause) {
      console.error('Settlement PDF generation failed', cause)
      const detail = cause instanceof Error ? cause.message : 'The browser stopped the PDF export.'
      setError(`Could not create the PDF. ${detail} Please try again or use a recent version of Safari or Chrome.`)
    } finally {
      setBusy(false)
    }
  }

  async function share() {
    if (!generated || sharing) return
    setError('')
    if (!navigator.share || typeof File !== 'function' || !(generated.file instanceof File) || !navigator.canShare?.({ files: [generated.file] })) {
      pdfRef.current?.click()
      setMessage('The PDF is open. Use your phone’s Share or Save controls from the PDF viewer.')
      return
    }
    setSharing(true)
    try {
      await navigator.share({ files: [generated.file], title: 'Varnam payment cleared' })
      setMessage('PDF handed to your sharing app.')
    } catch (cause) {
      if (!(cause instanceof Error && cause.name === 'AbortError')) {
        pdfRef.current?.click()
        setMessage('The PDF is open. Use your phone’s Share or Save controls from the PDF viewer.')
      }
    } finally {
      setSharing(false)
    }
  }

  const safeReviewUrl = normalizeReviewUrl(draft.reviewUrl)
  const displayCustomer = draft.customer.trim() || 'Client Name'

  return (
    <main className={`${baseStyles.shell} ${brandScript.variable}`}>
      <div className={`${baseStyles.container} ${styles.containerWide}`}>
        <Link href="/admin" className={baseStyles.back}>← Back to admin</Link>
        <header className={baseStyles.header}>
          <h1>Payment cleared &amp; thank you</h1>
          <p>A handover note confirming full payment, with a thank-you and Google review link.</p>
        </header>
        <div className={`${baseStyles.layout} ${styles.layoutWide}`}>
          <form
            onSubmit={generate}
            onInvalidCapture={event => {
              const details = (event.target as HTMLElement).closest('details')
              if (details) details.open = true
            }}
            className={baseStyles.form}
          >
            <fieldset disabled={!hydrated || busy || sharing} className={baseStyles.fields}>
              <legend className={baseStyles.srOnly}>Settlement details</legend>

              <label htmlFor="settlement-customer">Client name <span>(required)</span></label>
              <input
                id="settlement-customer"
                autoComplete="name"
                required
                maxLength={100}
                placeholder="Who is this for?"
                value={draft.customer}
                onChange={event => update('customer', event.target.value)}
              />

              <label htmlFor="settlement-reference">Reference / Invoice No. <span>(required)</span></label>
              <input
                id="settlement-reference"
                required
                maxLength={40}
                placeholder="e.g. INV-2027-001"
                value={draft.reference}
                onChange={event => update('reference', event.target.value)}
              />

              <label htmlFor="settlement-project">Project <span>(optional)</span></label>
              <textarea
                id="settlement-project"
                rows={2}
                maxLength={240}
                placeholder="e.g. Interior wall painting"
                value={draft.projectReference}
                onChange={event => update('projectReference', event.target.value)}
              />

              <details className={baseStyles.more}>
                <summary>More details <span>Dates, address, signatory &amp; review link</span></summary>
                <label htmlFor="settlement-date">Document date</label>
                <input
                  id="settlement-date"
                  type="date"
                  required
                  min="1900-01-01"
                  max="9999-12-31"
                  value={draft.date}
                  onChange={event => update('date', event.target.value)}
                />
                <label htmlFor="settlement-paid-date">Cleared on</label>
                <input
                  id="settlement-paid-date"
                  type="date"
                  required
                  min="1900-01-01"
                  max="9999-12-31"
                  value={draft.settlementDate}
                  onChange={event => update('settlementDate', event.target.value)}
                />
                <label htmlFor="settlement-address">Site address <span>(optional)</span></label>
                <textarea
                  id="settlement-address"
                  rows={2}
                  maxLength={300}
                  value={draft.address}
                  onChange={event => update('address', event.target.value)}
                />
                <label htmlFor="settlement-signatory">Your name / role <span>(optional)</span></label>
                <input
                  id="settlement-signatory"
                  maxLength={80}
                  placeholder="e.g. Rajesh Kumar, Proprietor"
                  value={draft.signatoryName}
                  onChange={event => update('signatoryName', event.target.value)}
                />
                <label htmlFor="settlement-review-url">Google review link <span>(optional)</span></label>
                <input
                  id="settlement-review-url"
                  type="url"
                  inputMode="url"
                  maxLength={300}
                  placeholder={DEFAULT_REVIEW_URL}
                  value={draft.reviewUrl}
                  onChange={event => update('reviewUrl', event.target.value)}
                />
              </details>

              <button className={baseStyles.primary} style={{ marginTop: 28 }} type="submit">
                {!hydrated ? 'Loading…' : busy ? 'Creating PDF…' : generated ? 'Generate PDF again' : 'Generate PDF'}
              </button>
            </fieldset>
            <p className={baseStyles.hint}>Customer details stay in this tab. Download your PDF before leaving.</p>
          </form>

          <section className={baseStyles.preview} ref={previewRef} tabIndex={-1} aria-label="Document preview">
            {generated ? (
              <>
                <div className={baseStyles.previewHeading}>
                  <h2>Your PDF is ready</h2>
                  <span>{generated.previews.length} {generated.previews.length === 1 ? 'page' : 'pages'}</span>
                </div>
                <div className={baseStyles.actions}>
                  <button className={baseStyles.primary} type="button" disabled={sharing} onClick={share}>
                    {sharing ? 'Sharing…' : 'Share PDF'}
                  </button>
                  <a className={baseStyles.secondary} href={generated.url} target="_blank" rel="noopener noreferrer" ref={pdfRef}>
                    Open PDF
                  </a>
                </div>
                <p className={baseStyles.hint}>On a phone, open the PDF and use the viewer’s Share or Save option.</p>
                {generated.previews.map((src, index) => (
                  // A local canvas preview displays the exact exported PDF page.
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={index}
                    src={src}
                    alt={`Payment cleared letter for ${draft.customer}. Page ${index + 1}.`}
                    width={1240}
                    height={1754}
                    className={baseStyles.page}
                  />
                ))}
                <button
                  className={baseStyles.newDocument}
                  disabled={sharing}
                  type="button"
                  onClick={() => {
                    if (!window.confirm('Start a new document? Download or share this PDF first.')) return
                    setDraft(newSettlementDraft())
                    setGenerated(null)
                    setMessage('')
                    setError('')
                    document.getElementById('settlement-customer')?.focus()
                  }}
                >
                  Start a new document
                </button>
              </>
            ) : (
              <div className={styles.paper}>
                <div className={styles.swatchBar} aria-hidden="true">
                  <span />
                  <span />
                  <span />
                  <span />
                </div>
                <div className={styles.paperInner}>
                  <div className={styles.letterhead}>
                    <Image
                      src="/images/branding/varnam-logo.png"
                      alt="Varnam Painting & Designs logo"
                      width={510}
                      height={470}
                      className={styles.logo}
                    />
                    <div className={styles.identity}>
                      <p className={styles.brand}>{agency.displayName}</p>
                      <div className={styles.address}>{agency.address.map(line => <p key={line}>{line}</p>)}</div>
                      <div className={styles.contact}><span>{agency.phone}</span><span>{agency.website}</span></div>
                    </div>
                    <div className={styles.stamp}>
                      <span>Payment cleared</span>
                      <strong>{draft.reference}</strong>
                    </div>
                  </div>

                  <div className={styles.hero}>
                    <div className={styles.greeting}>
                      <p className={styles.greetingLead}>Thank you,</p>
                      <h2 className={styles.greetingName}>{displayCustomer}.</h2>
                      <p className={styles.greetingNote}>
                        Your project is complete and all dues have been settled in full. No balance remains.
                      </p>
                    </div>
                    <div className={styles.seal} aria-label="Paid in full seal">
                      <div className={styles.sealInner}>
                        <svg className={styles.sealStar} viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M12 2.4l2.92 5.92 6.53.95-4.72 4.6 1.11 6.5L12 17.3l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.4z" />
                        </svg>
                        <div className={styles.sealMain}>
                          <strong>PAID</strong>
                          <span>IN FULL</span>
                        </div>
                        <span className={styles.sealDate}>{formatSealDate(draft.settlementDate)}</span>
                      </div>
                    </div>
                  </div>

                  <div className={styles.ledger}>
                    <dl className={styles.ledgerGrid}>
                      <div className={styles.ledgerItem}>
                        <dt>Date</dt>
                        <dd>{formatLongDate(draft.date)}</dd>
                      </div>
                      <div className={styles.ledgerItem}>
                        <dt>Reference</dt>
                        <dd>{draft.reference || '—'}</dd>
                      </div>
                      <div className={styles.ledgerItem}>
                        <dt>Project</dt>
                        <dd>{draft.projectReference.trim() || 'Painting & design work'}</dd>
                      </div>
                      <div className={`${styles.ledgerItem} ${styles.ledgerRight}`}>
                        <dt>Cleared on</dt>
                        <dd>{formatLongDate(draft.settlementDate)}</dd>
                      </div>
                    </dl>
                    {draft.address.trim() && (
                      <div className={styles.siteLine}>
                        <span>Site address</span>
                        <span>{draft.address}</span>
                      </div>
                    )}
                  </div>

                  <p className={styles.appreciation}>
                    It was a genuine pleasure bringing fresh colour to your space. Thank you for welcoming {agency.displayName} into your home—we are always glad to help whenever you need us again.
                  </p>

                  <div className={styles.reviewBand}>
                    <div className={styles.shortRule} />
                    <div className={styles.stars} aria-label="5 stars">
                      <StarIcon />
                      <StarIcon />
                      <StarIcon />
                      <StarIcon />
                      <StarIcon />
                    </div>
                    <h3>Happy with our work?</h3>
                    <p>A quick Google review helps other homeowners find our small team.</p>
                    {safeReviewUrl ? (
                      <>
                        <a href={safeReviewUrl} target="_blank" rel="noopener noreferrer" className={styles.reviewButton}>
                          Leave a Google Review
                        </a>
                        <span className={styles.reviewUrl}>{safeReviewUrl.replace(/^https?:\/\//, '')}</span>
                      </>
                    ) : (
                      <p className={styles.reviewFallback}>Search “Varnam Painting &amp; Designs” on Google to leave a review.</p>
                    )}
                  </div>

                  <div className={styles.closing}>
                    <div className={styles.signoffText}>
                      <p>Warm regards,</p>
                      {draft.signatoryName.trim() && <strong>{draft.signatoryName.trim()}</strong>}
                      <p className={styles.signoffBrand}>{agency.displayName}</p>
                      <p>{agency.phone} | {agency.website}</p>
                    </div>
                    <div className={styles.signoffSig}>
                      <Image
                        src="/images/branding/signature.png"
                        alt="Authorised signature"
                        width={96}
                        height={72}
                        className={baseStyles.signatureImage}
                      />
                      <span>Authorised signatory</span>
                    </div>
                  </div>

                  <div className={styles.footer}>
                    <span>Bringing life to spaces through colours.</span>
                    <span>Page 1</span>
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>
        {error && <p className={baseStyles.error} role="alert">{error}</p>}
        <p className={baseStyles.status} role="status" aria-live="polite">{message}</p>
      </div>
    </main>
  )
}
