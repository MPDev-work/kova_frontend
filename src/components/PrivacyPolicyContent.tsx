import type { ReactNode } from 'react';

export const PRIVACY_POLICY_LAST_UPDATED = 'November 29, 2026';
export const PRIVACY_CONTACT_EMAIL = 'privacy@kovashops.store';

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="flex flex-col gap-2.5 scroll-mt-24">
      <h2 className="text-[20px] font-semibold text-black">{title}</h2>
      <div className="flex flex-col gap-2.5 text-[14.5px] text-[#555555] leading-[1.7]">
        {children}
      </div>
    </section>
  );
}

function List({ items }: { items: ReactNode[] }) {
  return (
    <ul className="list-disc pl-5 flex flex-col gap-1.5">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}

export function PrivacyPolicyContent() {
  return (
    <article className="flex flex-col gap-7">
      <header className="flex flex-col gap-2">
        <span className="self-start bg-[#ffefe6] text-[#ff6e20] px-3.5 py-1 rounded-full text-[12px] font-bold">
          PRIVACY POLICY
        </span>
        <h1 className="text-[30px] sm:text-[34px] font-bold text-black leading-tight">
          Kova Privacy Policy
        </h1>
        <p className="text-[13px] text-[#767676]">
          Last updated: {PRIVACY_POLICY_LAST_UPDATED}
        </p>
        <p className="text-[14.5px] text-[#555555] leading-[1.7] max-w-[820px]">
          This Privacy Policy explains how Kova Global Store &amp; Logistics
          Co., Ltd. (&quot;Kova&quot;, &quot;we&quot;, &quot;us&quot;)
          collects, uses, shares, and protects personal information when you
          use the Kova marketplace at https://kovashops.store, our APIs at
          https://api.kovashops.store, and related services (together, the
          &quot;Service&quot;). By using the Service you agree to the practices
          described below.
        </p>
      </header>

      <Section id="information-we-collect" title="1. Information we collect">
        <p>
          <strong className="text-black">Information you give us:</strong>
        </p>
        <List
          items={[
            'Account details: full name, email address, phone number, and a password (stored only as a secure hash).',
            'Delivery details: shipping addresses, province, district, commune, and optional Google Maps location links.',
            'Seller application details: store name, description, business address, business phone and email, and optional business registration number and tax ID.',
            'Content you create: product listings, images and videos you upload, reviews, chat messages with sellers or support, and support tickets.',
          ]}
        />
        <p>
          <strong className="text-black">Information collected automatically:</strong>
        </p>
        <List
          items={[
            'Order and transaction records, including items purchased, amounts, payment method, and payment status.',
            'Device and usage data such as IP address, browser type, pages visited, and timestamps, used for security and to keep the Service working.',
            'Preferences stored in your browser (local storage), such as language, currency, cart contents, and privacy settings.',
          ]}
        />
      </Section>

      <Section id="google-user-data" title="2. Google Sign-In and Google user data">
        <p>
          You can choose to sign in to Kova with your Google account. When you
          do, we request only the following basic scopes:{' '}
          <code className="text-black">openid</code>,{' '}
          <code className="text-black">email</code>, and{' '}
          <code className="text-black">profile</code>.
        </p>
        <p>From Google we receive and store only:</p>
        <List
          items={[
            'Your Google account ID (to link your Google login to your Kova account).',
            'Your email address and whether it is verified (to create or sign in to your account and to send order notifications).',
            'Your name and profile picture URL (to display on your Kova profile).',
          ]}
        />
        <p>
          We use this Google user data <strong className="text-black">only</strong>{' '}
          to authenticate you and to create and personalize your Kova account.
          We do not access your Gmail, contacts, Drive, calendar, or any other
          Google data. We do not sell Google user data, do not use it for
          advertising, and do not share it with third parties except as needed
          to operate the Service (for example, our hosting provider) or when
          required by law.
        </p>
        <p>
          Kova&apos;s use and transfer of information received from Google APIs
          adheres to the{' '}
          <a
            href="https://developers.google.com/terms/api-services-user-data-policy"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#ff6e20] hover:underline"
          >
            Google API Services User Data Policy
          </a>
          , including the Limited Use requirements.
        </p>
        <p>
          You can revoke Kova&apos;s access at any time from your Google
          Account at{' '}
          <a
            href="https://myaccount.google.com/permissions"
            target="_blank"
            rel="noopener noreferrer"
            className="text-[#ff6e20] hover:underline"
          >
            myaccount.google.com/permissions
          </a>
          , and you can ask us to delete the data we received from Google as
          described in Section 7.
        </p>
        <p>
          You can also sign in with your Facebook account. When you do, we
          request only <code className="text-black">public_profile</code> and{' '}
          <code className="text-black">email</code> to store your Facebook user
          ID, email address, name, and profile picture URL solely to create and
          authenticate your Kova account. You can remove Kova from your Facebook
          Apps &amp; Websites settings at any time or request deletion under
          Section 7.
        </p>
      </Section>

      <Section id="how-we-use" title="3. How we use your information">
        <List
          items={[
            'Create and manage your account and authenticate you securely.',
            'Process orders, payments, deliveries, returns, and refunds.',
            'Let buyers and sellers communicate about orders through Kova chat.',
            'Review and approve seller store applications.',
            'Send transactional messages such as order confirmations, payment receipts, and account security alerts.',
            'Send promotional emails only if you subscribe; you can unsubscribe at any time.',
            'Detect and prevent fraud, abuse, and security incidents.',
            'Comply with legal, tax, and accounting obligations in Cambodia.',
          ]}
        />
      </Section>

      <Section id="sharing" title="4. How we share information">
        <p>We do not sell your personal information. We share it only:</p>
        <List
          items={[
            'With sellers on Kova, who receive the name, phone number, and delivery address needed to fulfil your order.',
            'With payment providers, including the National Bank of Cambodia Bakong KHQR system and card processors, to complete payments.',
            'With delivery and logistics partners, to ship your orders.',
            'With service providers that host and operate the Service on our behalf, such as cloud hosting (Vercel and our API servers), Cloudinary for image and video storage, and email delivery providers. They may use the data only to provide services to us.',
            'When required by law, court order, or to protect the rights, safety, and property of Kova, our users, or the public.',
            'In connection with a merger, acquisition, or sale of assets, subject to this Policy.',
          ]}
        />
      </Section>

      <Section id="cookies" title="5. Cookies and local storage">
        <p>
          Kova uses browser local storage and essential cookies to keep you
          signed in, remember your cart and preferences, and protect against
          fraud. We do not use third-party advertising cookies. You can clear
          this data through your browser settings, but some features may stop
          working.
        </p>
      </Section>

      <Section id="retention-security" title="6. Data retention and security">
        <p>
          We keep personal information for as long as your account is active
          or as needed to provide the Service. Order and payment records may be
          kept longer where required for legal, tax, or dispute-resolution
          purposes. When data is no longer needed we delete or anonymize it.
        </p>
        <p>
          We protect data using HTTPS encryption in transit, hashed passwords,
          token-based authentication, role-based access controls, and limited
          staff access. No method of transmission or storage is 100% secure,
          but we work to protect your information and will notify you of any
          breach as required by law.
        </p>
      </Section>

      <Section id="your-rights" title="7. Your rights and choices">
        <List
          items={[
            'Access and update your profile, addresses, and preferences from your Account settings.',
            'Manage privacy preferences from Account > Privacy Settings.',
            'Unsubscribe from marketing emails using the link in any email.',
            `Request a copy of your data, or deletion of your account and associated data (including data received from Google or Facebook), by emailing ${PRIVACY_CONTACT_EMAIL}. We will respond within 30 days.`,
            'Disconnect Google or Facebook Sign-In at any time from your Google Account permissions or Facebook Apps & Websites settings.',
          ]}
        />
      </Section>

      <Section id="children" title="8. Children's privacy">
        <p>
          The Service is not directed to children under 13, and we do not
          knowingly collect personal information from them. If you believe a
          child has provided us with personal information, contact us and we
          will delete it.
        </p>
      </Section>

      <Section id="international" title="9. International transfers">
        <p>
          Kova is operated from Cambodia. Our service providers may process
          data in other countries. When this happens, we take reasonable steps
          to ensure your information remains protected in line with this
          Policy.
        </p>
      </Section>

      <Section id="changes" title="10. Changes to this policy">
        <p>
          We may update this Privacy Policy from time to time. We will post the
          new version on this page and update the &quot;Last updated&quot;
          date. If changes are significant, we will notify you by email or
          through the Service.
        </p>
      </Section>

      <Section id="contact" title="11. Contact us">
        <p>
          Kova Global Store &amp; Logistics Co., Ltd.
          <br />
          Phnom Penh, Kingdom of Cambodia
          <br />
          Email:{' '}
          <a
            href={`mailto:${PRIVACY_CONTACT_EMAIL}`}
            className="text-[#ff6e20] hover:underline"
          >
            {PRIVACY_CONTACT_EMAIL}
          </a>
          <br />
          Website:{' '}
          <a href="https://kovashops.store" className="text-[#ff6e20] hover:underline">
            https://kovashops.store
          </a>
        </p>
      </Section>
    </article>
  );
}

export function PrivacyPolicyPage() {
  return (
    <div className="kova-container px-4 lg:px-6 pt-6 pb-12">
      <div className="bg-white border border-[#ececec] p-6 sm:p-10 rounded-[24px]">
        <PrivacyPolicyContent />
      </div>
    </div>
  );
}
