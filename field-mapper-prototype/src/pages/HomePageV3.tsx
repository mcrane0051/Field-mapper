import { useState, useRef, useEffect } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import {
  Button,
  Alert,
  Banner,
  Tag,
  Tabs,
  ComboBox,
  TextField,
  AWSIcon,
  MicrosoftIcon,
  GoogleIcon,
  CoSellIcon,
  OffersIcon,
  ListingsIcon,
  HelpIcon,
  WarningIcon,
  SelectionTag,
  ArrowRightIcon,
  CloseIcon,
  ExpandIcon,
  CollapseIcon
} from '@tackle-io/design-system';
import {
  LISTINGS_BY_ACCOUNT,
  LISTING_FIELDS,
  SALESFORCE_FIELDS,
  SF,
  Row,
  Section,
  DefaultValueInput
} from './HomePage';

/* -------------------------------------------------------------------------- */
/* Version 3 — the 3-tab model                                                */
/*                                                                            */
/*   Direct offer fields | Partner offer fields | Listing fields             */
/*                                                                            */
/* - Offer-type tabs hold the OFFER-level fields (full parity with V1, plus a */
/*   partner delta). Direct and Partner are independent documents that can    */
/*   diverge (CPPO), so sharing is EXPLICIT via a pull-based "Copy from"       */
/*   right-side drawer with a preview/diff and overwrite callout.             */
/* - Listing fields tab holds LISTING-scoped fields, DEDUPED across the        */
/*   catalog: a field on N listings is ONE shared row (mapping + default),     */
/*   badged with its listings. No propagation checkbox.                        */
/* -------------------------------------------------------------------------- */

const ACCOUNT = 'eu';
const shortName = (name: string) => name.replace(/\s*\(.*\)\s*$/, '');
const asOpt = (labels: string[]) => labels.map((l) => ({ value: l, label: l }));

// Default-value picklist option sets (mirror V1)
const RENEWAL_OPTIONS = asOpt(['Yes', 'No']);
const RENEWAL_TYPE_OPTIONS = asOpt(['Auto-renew', 'Manual renewal', 'Do not renew']);
const LISTING_DEFAULT_OPTIONS = asOpt(['Hooli Premium', 'Hooli Basic', 'Hooli Standard API', 'Hooli Enterprise']);
const PAYMENT_MODEL_OPTIONS = asOpt(['Paid upfront', 'Payment schedule', 'Usage-based']);
const CONTRACT_START_OPTIONS = asOpt(['On offer acceptance', 'On subscription', 'Custom date']);
const CURRENCY_OPTIONS = asOpt(['USD', 'EUR', 'GBP', 'JPY']);

const CONTRACT_VALUE_TYPE_OPTIONS = asOpt([
  'Total contract value (TCV)',
  'Annual contract value (ACV)',
  'Monthly recurring revenue (MRR)'
]);
const GENERATOR_FREQUENCY_OPTIONS = asOpt([
  'Monthly',
  'Annually',
  'Quarterly',
  'Semi-annually'
]);
const SF_CONTACT_OBJECT_OPTIONS = asOpt([SF.contactRoles]);
const SF_LINE_ITEM_OBJECT_OPTIONS = asOpt([SF.quoteLineItems]);

// When a field has a parent object mapping, its child fields are scoped to that
// object: their options all start with the object's leaf name (e.g. "QuoteLineItems > ...").
const CHILD_FIELDS_BY_OBJECT: Record<string, string[]> = {
  OpportunityContactRoles: ['Full Name', 'Email', 'Title', 'Role', 'Phone', 'Company'],
  QuoteLineItems: [
    'Product Name',
    'Product Code',
    'SKU',
    'Description',
    'Quantity',
    'Unit Price',
    'Total Price',
    'Discount',
    'Start Date',
    'End Date',
    'Invoice Date',
    'Fee Amount'
  ]
};
// Leaf = last segment of the object path, e.g. "Opportunity > Quote > QuoteLineItems" -> "QuoteLineItems"
const objectLeaf = (path: string) => (path ? path.split('>').pop()!.trim() : '');
const childOptionsFor = (path: string) =>
  (CHILD_FIELDS_BY_OBJECT[objectLeaf(path)] || []).map((f) => {
    const v = `${objectLeaf(path)} > ${f}`;
    return { value: v, label: v };
  });

// Every shared offer field that can be copied between Direct and Partner.
const COPYABLE_OFFER_FIELDS: Array<{ key: string; label: string }> = [
  { key: 'aws_account_id', label: 'AWS account ID' },
  { key: 'company_name', label: 'Company name' },
  { key: 'buyer_contact_obj', label: 'Salesforce object for buyer contact' },
  { key: 'contact_fullname', label: 'Full name' },
  { key: 'contact_email', label: 'Email' },
  { key: 'contact_title', label: 'Title' },
  { key: 'offer_name', label: 'Offer name' },
  { key: 'offer_description', label: 'Offer description' },
  { key: 'renewal', label: 'Renewal' },
  { key: 'renewal_type', label: 'Renewal type' },
  { key: 'deadline', label: 'Offer acceptance deadline' },
  { key: 'country_codes', label: 'Country codes' },
  { key: 'listing', label: 'Listing' },
  { key: 'payment_model', label: 'Payment model' },
  { key: 'contract_start', label: 'Contract start' },
  { key: 'currency', label: 'Currency' },
  { key: 'offer_duration', label: 'Offer duration' },
  { key: 'start_date', label: 'Start date' },
  { key: 'end_date', label: 'End date' },
  { key: 'contract_dimension_obj', label: 'Salesforce object for contract dimensions' },
  { key: 'contract_dimension_field', label: 'Dimension' },
  { key: 'contract_api_name', label: 'API name' },
  { key: 'contract_quantity', label: 'Quantity' },
  { key: 'contract_price_per', label: 'Price per unit' },
  { key: 'payment_schedule_obj', label: 'Salesforce object for payment schedule' },
  { key: 'invoice_date', label: 'Invoice date' },
  { key: 'payment_amt', label: 'Payment amount' },
  { key: 'usage_end_date', label: 'Usage end date' },
  { key: 'new_service_end_date', label: 'New service end date' },
  { key: 'usage_pricing_obj', label: 'Salesforce object for usage pricing' },
  { key: 'usage_match_key', label: 'Usage dimension' },
  { key: 'usage_fee', label: 'Fee amount' },
  { key: 'eula_version', label: 'EULA version' },
  { key: 'marketplace_fee', label: 'Marketplace fee' },
  { key: 'notify_emails', label: 'Email addresses' }
];

// Direct offer starts fully mapped.
const INITIAL_DIRECT_MAPPINGS: Record<string, string> = {
  aws_account_id: SF.awsId,
  company_name: SF.accountName,
  buyer_contact_obj: SF.contactRoles,
  contact_fullname: 'OpportunityContactRoles > Full Name',
  contact_email: 'OpportunityContactRoles > Email',
  contact_title: 'OpportunityContactRoles > Title',
  renewal: SF.expiration,
  renewal_type: SF.expiration,
  deadline: SF.expiration,
  country_codes: SF.accountName,
  listing: SF.accountName,
  payment_model: SF.startDate,
  contract_start: SF.startDate,
  currency: SF.awsId,
  offer_duration: SF.startDate,
  start_date: SF.startDate,
  end_date: SF.endDate,
  contract_dimension_obj: SF.quoteLineItems,
  contract_dimension_field: 'QuoteLineItems > Product Name',
  contract_api_name: 'QuoteLineItems > SKU',
  contract_quantity: 'QuoteLineItems > Quantity',
  contract_price_per: 'QuoteLineItems > Unit Price',
  payment_schedule_obj: SF.quoteLineItems,
  invoice_date: 'QuoteLineItems > Invoice Date',
  payment_amt: 'QuoteLineItems > Total Price',
  usage_end_date: SF.endDate,
  new_service_end_date: SF.endDate,
  usage_pricing_obj: SF.quoteLineItems,
  // Left unmapped by default so the guided "select field -> modal opens" flow is demoable.
  usage_fee: 'QuoteLineItems > Fee Amount',
  eula_version: SF.expiration,
  marketplace_fee: SF.startDate,
  notify_emails: SF.contactEmail,
  generator_val: SF.quoteTotalPrice,
  generator_freq: SF.quotePaymentTerms,
  generator_first_pay_date: SF.quoteFirstPaymentDate,
  generator_v2_freq: SF.quotePaymentTerms,
  generator_v2_first_pay_date: SF.quoteFirstPaymentDate
};
const INITIAL_DIRECT_DEFAULTS: Record<string, string> = {
  offer_name: '{Opportunity > Account > Account Name} - Private Offer',
  generator_val_type: 'Total contract value (TCV)',
  generator_freq: 'Monthly',
  generator_v2_freq: 'Monthly'
};

// Partner offer starts PARTIALLY mapped, with a few values that DIFFER from Direct,
// so "Copy from Direct offer" immediately shows the overwrite callout.
const INITIAL_PARTNER_MAPPINGS: Record<string, string> = {
  company_name: SF.awsId, // differs from Direct (accountName) → will show "Overwrites"
  buyer_contact_obj: SF.contactRoles, // parent selected so the scoped child combo is enabled
  contact_email: 'OpportunityContactRoles > Role', // differs from Direct (… > Email) → "Overwrites"
  deadline: SF.startDate // differs from Direct (expiration) → "Overwrites"
};
const INITIAL_PARTNER_DEFAULTS: Record<string, string> = {
  offer_name: '{Opportunity > Account > Account Name} Private Offer - CPPO', // CPPO divergence → "Overwrites"
  generator_val_type: 'Total contract value (TCV)',
  generator_freq: 'Monthly',
  generator_v2_freq: 'Monthly'
};

const ACCOUNT_SETTINGS_TABS = [
  { id: 'subscription', label: 'Subscription' },
  { id: 'preferences', label: 'Preferences' },
  { id: 'marketplace', label: 'Marketplace' },
  { id: 'cosell', label: 'Co-Sell' },
  { id: 'field-mapper', label: 'Field mapper' },
  { id: 'm2m', label: 'M2M apps' }
];

const OFFER_TABS = [
  { id: 'direct', label: 'Direct offer fields' },
  { id: 'partner', label: 'Partner offer fields' },
  { id: 'listing', label: 'Listing fields' }
];

// Fields that exist on the Direct offer but are NOT shown on the Partner offer.
// These are excluded from the "Copy from Direct offer" diff when Partner is the target.
const PARTNER_HIDDEN_FIELDS = new Set([
  'buyer_contact_obj',
  'contact_fullname',
  'contact_email',
  'contact_title',
  'country_codes',
  'offer_duration',
  'start_date',
  'end_date',
  'new_service_end_date'
]);

// Mock Salesforce product codes mapping to Tackle composite targets [Listing] > [SKU]
const DEFAULT_SKU_ROWS = [
  { sfdcCode: 'PROD-PREM-API', defaultTarget: 'Hooli Premium > api_overage', defaultRate: '$0.50' },
  { sfdcCode: 'PROD-BASIC-API', defaultTarget: 'Hooli Basic > api_overage', defaultRate: '$0.10' },
  { sfdcCode: 'PROD-PREM-ADD', defaultTarget: 'Hooli Premium > add_charge', defaultRate: '$0.01' },
  { sfdcCode: 'PROD-ENT-ADD', defaultTarget: 'Hooli Enterprise > add_charge', defaultRate: '$0.00' }
];

// Public pricing for each listing's usage dimensions. Formatted as custom unique
// rates up to 8 decimal points, keeping each under 10 cents USD as requested.
const PUBLIC_LISTING_PRICES: Record<string, string> = {
  'Hooli Basic > Overage': '$0.08000000',
  'Hooli Enterprise > Add_charge': '$0.01500000',
  'Hooli Enterprise > Add_units': '$0.00500000',
  'Hooli Enterprise > Add_users': '$0.04500000',
  'Hooli Enterprise > Overage': '$0.09000000',
  'Hooli Premium > Add_charge': '$0.02000000',
  'Hooli Premium > Add_units': '$0.00750000',
  'Hooli Premium > Overage': '$0.07000000',
  'Hooli Standard API > Add_units': '$0.00350000'
};

// Formats a stored "Listing > SKU" value as "SKU (Listing)" for display in the
// default-pricing table.
const skuTargetLabel = (value: string) => {
  const [listing, sku] = value.split(' > ');
  return sku ? `${sku} (${listing})` : value;
};

// Chip label for the mapping multi-select: "[Listing]: [Dimension]" (mirrors the
// filter-chip pattern the UX Director referenced).
const skuChipLabel = (value: string) => {
  const [listing, dim] = value.split(' > ');
  return dim ? `${listing}: ${dim}` : value;
};

// Usage dimensions grouped by listing (parent) -> dimensions (children). The
// stored value keeps the "Listing > SKU" shape (used by fee-pricing + mappedSkus).
const SKU_GROUPS: Array<{ listing: string; dims: string[] }> = [
  { listing: 'Hooli Premium', dims: ['Overage', 'Add_charge', 'Add_units'] },
  { listing: 'Hooli Basic', dims: ['Overage'] },
  { listing: 'Hooli Standard API', dims: ['Add_units'] },
  { listing: 'Hooli Enterprise', dims: ['Overage', 'Add_charge', 'Add_units', 'Add_users'] }
];

// Custom multi-select for mapping a Salesforce value to usage dimensions.
// The stock ComboBox renders the same string for the dropdown row and the chip,
// so we build this to get a grouped (listing -> dimension) menu with clean child
// labels AND chips formatted as "[Listing]: [Dimension]" via SelectionTag.
function SkuMultiSelect({
  values,
  onChange,
  placeholder
}: {
  values: string[];
  onChange: (values: string[]) => void;
  placeholder: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [open]);

  const toggle = (val: string) => {
    onChange(values.includes(val) ? values.filter((v) => v !== val) : [...values, val]);
  };

  return (
    <div ref={ref} style={{ position: 'relative', width: '100%' }}>
      {/* Control */}
      <div
        onClick={() => setOpen((o) => !o)}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          flexWrap: 'wrap',
          minHeight: '38px',
          padding: '5px 8px',
          border: `1px solid ${open ? 'var(--color-blue-70)' : 'var(--color-neutral-40)'}`,
          boxShadow: open ? '0 0 0 1px var(--color-blue-70)' : 'none',
          borderRadius: 'var(--border-radius-base)',
          backgroundColor: 'var(--color-neutral-0)',
          cursor: 'pointer',
          fontFamily: 'var(--font-family-primary)'
        }}
      >
        {values.length === 0 && (
          <span style={{ color: 'var(--color-neutral-70)', fontSize: '14px', padding: '0 2px' }}>
            {placeholder}
          </span>
        )}
        {values.map((v) => (
          <span
            key={v}
            style={{ display: 'inline-flex' }}
            onClick={(e) => e.stopPropagation()}
          >
            <SelectionTag onRemove={() => toggle(v)}>
              {skuChipLabel(v)}
            </SelectionTag>
          </span>
        ))}
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '4px' }}>
          {values.length > 0 && (
            <button
              type="button"
              aria-label="Clear all"
              onClick={(e) => {
                e.stopPropagation();
                onChange([]);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '16px',
                height: '16px',
                background: 'none',
                border: 'none',
                padding: 0,
                cursor: 'pointer',
                color: 'var(--color-neutral-90)'
              }}
            >
              <CloseIcon size="small" />
            </button>
          )}
          <span
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '24px',
              height: '24px',
              color: 'var(--color-neutral-90)'
            }}
          >
            {open ? <CollapseIcon /> : <ExpandIcon />}
          </span>
        </div>
      </div>

      {/* Dropdown */}
      {open && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 4px)',
            left: 0,
            right: 0,
            zIndex: 102,
            maxHeight: '280px',
            overflowY: 'auto',
            backgroundColor: 'var(--color-neutral-0)',
            border: '1px solid var(--color-neutral-30)',
            borderRadius: 'var(--border-radius-base)',
            boxShadow: 'var(--elevation-400)',
            padding: '6px 0'
          }}
        >
          {SKU_GROUPS.map((group) => (
            <div key={group.listing}>
              {/* Parent (listing) header — non-selectable */}
              <div
                style={{
                  padding: '8px 16px 4px 16px',
                  fontSize: '14px',
                  fontWeight: 400,
                  color: 'var(--color-neutral-60)',
                  fontFamily: 'var(--font-family-primary)'
                }}
              >
                {group.listing}
              </div>
              {/* Child dimensions — selectable */}
              {group.dims.map((dim) => {
                const val = `${group.listing} > ${dim}`;
                const selected = values.includes(val);
                return (
                  <div
                    key={val}
                    onClick={() => toggle(val)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '8px 16px 8px 28px',
                      fontSize: '14px',
                      color: 'var(--color-neutral-100)',
                      fontFamily: 'var(--font-family-primary)',
                      cursor: 'pointer',
                      backgroundColor: selected ? 'var(--color-blue-10)' : 'transparent'
                    }}
                    onMouseEnter={(e) => {
                      if (!selected) e.currentTarget.style.backgroundColor = 'var(--color-neutral-10)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = selected ? 'var(--color-blue-10)' : 'transparent';
                    }}
                  >
                    <span>{dim}</span>
                    {selected && <span style={{ color: 'var(--color-blue-70)', fontWeight: 700 }}>✓</span>}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const TACKLE_OBJECT_TABS = [
  { id: 'cosell', label: 'Co-Sell', icon: <CoSellIcon size="small" /> },
  { id: 'offers', label: 'Offers', icon: <OffersIcon size="small" /> }
];

const CLOUD_TABS = [
  { id: 'aws', label: 'AWS', icon: <AWSIcon size="small" /> },
  { id: 'azure', label: 'Microsoft', icon: <MicrosoftIcon size="small" /> },
  { id: 'gcp', label: 'Google', icon: <GoogleIcon size="small" /> }
];

// "Last saved" always reads as yesterday (mirrors V1)
const lastSavedLabel = () => {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const date = `${yesterday.getMonth() + 1}/${yesterday.getDate()}/${yesterday.getFullYear()}`;
  return `Last saved ${date} 10:01:01 EST`;
};

const CARD: CSSProperties = {
  backgroundColor: 'var(--color-neutral-0)',
  borderRadius: 'var(--border-radius-base)',
  border: '1px solid var(--color-neutral-20)'
};

/* --------------------- Listing-field dedupe helper ------------------------- */

type FieldDef = { key: string; label: string; type: string };
type DedupedField = { field: FieldDef; listings: string[] };

const dedupeSection = (section: 'registration' | 'additional' | 'usage'): DedupedField[] => {
  const listings = LISTINGS_BY_ACCOUNT[ACCOUNT] || [];
  const map = new Map<string, DedupedField>();
  listings.forEach((l) => {
    (LISTING_FIELDS[l.id]?.[section] || []).forEach((f) => {
      if (!map.has(f.key)) map.set(f.key, { field: f, listings: [] });
      map.get(f.key)!.listings.push(shortName(l.name));
    });
  });
  return [...map.values()];
};

export function HomePageV3() {
  const listings = LISTINGS_BY_ACCOUNT[ACCOUNT] || [];
  const totalListings = listings.length;

  const [activeSettingsTab, setActiveSettingsTab] = useState('field-mapper');
  const [tackleObject, setTackleObject] = useState('offers');
  const [activeCloud, setActiveCloud] = useState('aws');
  const [tab, setTab] = useState('direct');

  const [directMappings, setDirectMappings] = useState<Record<string, string>>(INITIAL_DIRECT_MAPPINGS);
  const [partnerMappings, setPartnerMappings] = useState<Record<string, string>>(INITIAL_PARTNER_MAPPINGS);
  const [directDefaults, setDirectDefaults] = useState<Record<string, string>>(INITIAL_DIRECT_DEFAULTS);
  const [partnerDefaults, setPartnerDefaults] = useState<Record<string, string>>(INITIAL_PARTNER_DEFAULTS);

  const [listingMappings, setListingMappings] = useState<Record<string, string>>({});
  const [listingDefaults, setListingDefaults] = useState<Record<string, string>>({});

  const [copyOpen, setCopyOpen] = useState(false);
  const [formulaOpen, setFormulaOpen] = useState(false);
  const [formulaApplied, setFormulaApplied] = useState(true);
  const [formulaType, setFormulaType] = useState('mrr');
  const [formulaExpanded, setFormulaExpanded] = useState(false);
  const [formulaAmountField, setFormulaAmountField] = useState('Opportunity > Quote > Amount');
  const [formulaDurationField, setFormulaDurationField] = useState('Opportunity > Quote > Contract Term');
  const [formulaDurationSource, setFormulaDurationSource] = useState('direct');
  const showFormulaGeneratorSection = true;
  const [hoveredCommon, setHoveredCommon] = useState<string | null>(null);
  const [hoveredHelp, setHoveredHelp] = useState<string | null>(null);
  const [saveAlert, setSaveAlert] = useState<string | null>(null);

  const labelWithTooltip = (labelKey: string, labelText: string, tooltipText: string) => {
    return (
      <span
        style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', cursor: 'default', position: 'relative' }}
        onMouseEnter={() => setHoveredHelp(labelKey)}
        onMouseLeave={() => setHoveredHelp(null)}
      >
        <span style={{
          fontFamily: 'var(--font-family-primary)',
          fontSize: '12px',
          fontWeight: 700,
          lineHeight: '20px',
          color: 'var(--Neutral-Neutral-70)'
        }}>
          {labelText}
        </span>
        <HelpIcon size="small" style={{ color: 'var(--color-neutral-50)', cursor: 'pointer' }} />
        {hoveredHelp === labelKey && (
          <div
            style={{
              position: 'absolute',
              bottom: '24px',
              left: 0,
              width: '240px',
              zIndex: 110,
              padding: '12px',
              borderRadius: '4px',
              backgroundColor: 'var(--color-neutral-100)',
              color: 'var(--color-neutral-0)',
              boxShadow: 'var(--elevation-400)',
              fontFamily: 'var(--font-family-primary)',
              fontSize: '12px',
              lineHeight: '20px',
              fontWeight: 'normal',
              textAlign: 'left'
            }}
          >
            {tooltipText}
          </div>
        )}
      </span>
    );
  };

  const [skuMapOpen, setSkuMapOpen] = useState(false);
  // Each Salesforce Product Code can map to MULTIPLE AWS SKUs (same dimension may
  // exist on several listings), so targets are stored as an array per code.
  const [skuMappings, setSkuMappings] = useState<Record<string, string[]>>({});
  const [feePricingOpen, setFeePricingOpen] = useState(false);
  // Default pricing is keyed by the mapped AWS SKU (e.g. "Hooli Premium > Overage").
  // Initialized with the unique listing public pricing by default.
  const [feeDefaults, setFeeDefaults] = useState<Record<string, string>>({ ...PUBLIC_LISTING_PRICES });

  // Unique AWS SKUs that have actually been mapped in the "Map SKU values" modal.
  // Sorted by dimension name (alpha); ties (same dimension on >1 listing) break by
  // listing name (alpha) — value shape is "Listing > Dimension".
  const mappedSkus = Array.from(
    new Set(
      Object.values(skuMappings)
        .flat()
        .filter(Boolean)
    )
  ).sort((a, b) => {
    const [aListing, aDim] = a.split(' > ');
    const [bListing, bDim] = b.split(' > ');
    return aDim.localeCompare(bDim) || aListing.localeCompare(bListing);
  });

  const mappedSkuCodes = DEFAULT_SKU_ROWS.filter(
    (r) => (skuMappings[r.sfdcCode] || []).length > 0
  ).length;

  // True when at least one mapped dimension's price differs from its public list
  // price — drives whether the "Reset" button in the pricing modal is enabled.
  const hasFeeOverride = mappedSkus.some(
    (sku) => (feeDefaults[sku] ?? PUBLIC_LISTING_PRICES[sku] ?? '') !== (PUBLIC_LISTING_PRICES[sku] ?? '')
  );

  const isPartner = tab === 'partner';
  const mappings = isPartner ? partnerMappings : directMappings;
  const setMappings = isPartner ? setPartnerMappings : setDirectMappings;
  const defaults = isPartner ? partnerDefaults : directDefaults;
  const setDefaults = isPartner ? setPartnerDefaults : setDirectDefaults;

  // The Salesforce field the value-mapping modal reads from. The mock value rows
  // only make sense for Product Code; any other field would surface that field's
  // own distinct values (which the prototype doesn't have), so we show a hint.
  const usageSourceField = mappings['usage_match_key'] || '';
  const usageSourceLeaf = usageSourceField.split(' > ').pop() || '';
  const usageSourceIsProductCode = usageSourceField === 'QuoteLineItems > Product Code';

  // Number of Salesforce values available to map, based on the selected source
  // field. Only Product Code has mock values in the prototype; other fields would
  // pull their own distinct values (0 here). Drives the "(x/y mapped)" cue.
  const totalSkuValues = usageSourceIsProductCode ? DEFAULT_SKU_ROWS.length : 0;
  const mappedSkuValues = usageSourceIsProductCode ? mappedSkuCodes : 0;

  /* --------------------------- Offer-row helpers ----------------------- */

  const mapCombo = (key: string) => (
    <ComboBox
      options={SALESFORCE_FIELDS}
      value={mappings[key] || ''}
      onChange={(val) => setMappings({ ...mappings, [key]: val })}
      placeholder="Choose a field"
      className="w-full"
    />
  );

  // Child field of a parent object mapping: options are scoped to the selected object.
  const childMapCombo = (
    key: string,
    parentKey: string,
    helperText?: string,
    onChanged?: (prev: string, next: string) => void
  ) => {
    const parentVal = mappings[parentKey] || '';
    return (
      <ComboBox
        options={childOptionsFor(parentVal)}
        value={mappings[key] || ''}
        onChange={(val) => {
          const prev = mappings[key] || '';
          setMappings({ ...mappings, [key]: val });
          if (prev !== val && onChanged) onChanged(prev, val);
        }}
        placeholder={parentVal ? 'Choose a field' : 'Select the object above first'}
        disabled={!parentVal}
        helperText={helperText}
        className="w-full"
      />
    );
  };

  const structRow = (
    key: string,
    label: ReactNode,
    type: string,
    defaultCell: 'input' | 'none' = 'input',
    placeholder = 'Enter a value',
    parentKey?: string
  ) => (
    <Row
      key={key}
      label={label}
      type={type}
      defaultValue={
        defaultCell === 'input' ? (
          <DefaultValueInput
            value={defaults[key] || ''}
            onChange={(next) => setDefaults({ ...defaults, [key]: next })}
            placeholder={placeholder}
          />
        ) : undefined
      }
    >
      {parentKey ? childMapCombo(key, parentKey) : mapCombo(key)}
    </Row>
  );

  const picklistRow = (
    key: string,
    label: ReactNode,
    options: Array<{ value: string; label: string }>,
    placeholder = 'Select a value'
  ) => (
    <Row
      key={key}
      label={label}
      type="Picklist"
      defaultValue={
        <ComboBox
          options={options}
          value={defaults[key] || ''}
          onChange={(val) => setDefaults({ ...defaults, [key]: val })}
          placeholder={placeholder}
          className="w-full"
        />
      }
    >
      {mapCombo(key)}
    </Row>
  );

  const parentObjectRow = (key: string, label: string, options: Array<{ value: string; label: string }>) => (
    <Row key={key} label={label}>
      <ComboBox
        options={options}
        value={mappings[key] || ''}
        onChange={(val) => setMappings({ ...mappings, [key]: val })}
        placeholder="Choose a field"
        className="w-full"
      />
    </Row>
  );

  const subHeader = (title: string, description?: string) => (
    <div style={{ marginTop: '24px' }}>
      <h3
        style={{
          margin: '0 0 4px 0',
          fontFamily: 'var(--font-family-primary)',
          fontSize: '16px',
          fontWeight: 400,
          lineHeight: '24px',
          color: 'var(--color-neutral-70)'
        }}
      >
        {title}
      </h3>
      {description ? (
        <p
          style={{
            margin: '0 0 8px 0',
            fontFamily: 'var(--font-family-primary)',
            fontSize: '12px',
            lineHeight: '20px',
            color: 'var(--color-neutral-70)'
          }}
        >
          {description}
        </p>
      ) : null}
    </div>
  );

  const offerView = (
    <div style={{ padding: '24px 48px' }}>
      {isPartner && (
        <Section title="Partner fields">
          {structRow('partner_name', 'Partner name', 'Text', 'none')}
          {structRow('partner_aws_account', 'Partner AWS account number', 'Text', 'none')}
        </Section>
      )}

      <Section title="Buyer fields">
        {structRow('aws_account_id', 'AWS account ID', 'Text', 'none')}
        {structRow('company_name', 'Company name', 'Text', 'none')}
        {!isPartner && (
          <>
            {subHeader(
              'Buyer contact fields',
              'Map the contact details of your buyer. Select the Salesforce object that stores it, then map the fields below.'
            )}
            {parentObjectRow('buyer_contact_obj', 'Salesforce object for buyer contact', SF_CONTACT_OBJECT_OPTIONS)}
            {structRow('contact_fullname', 'Full name', 'Text', 'none', 'Enter a value', 'buyer_contact_obj')}
            {structRow('contact_email', 'Email', 'Text', 'none', 'Enter a value', 'buyer_contact_obj')}
            {structRow('contact_title', 'Title', 'Text', 'none', 'Enter a value', 'buyer_contact_obj')}
          </>
        )}
      </Section>

      <Section title="Offer fields">
        <Row label="Offer name" type="Text" align="flex-start">
          <TextField
            multiline
            rows={2}
            value={defaults.offer_name || ''}
            onChange={(e) => setDefaults({ ...defaults, offer_name: e.target.value })}
            placeholder="Type @ to add dynamic fields."
            helperText="Text mode enabled. Use the '@' key to switch to Salesforce lookup mode to add dynamic fields."
          />
        </Row>
        <Row label="Offer description" type="Text" align="flex-start">
          <TextField
            multiline
            rows={2}
            value={defaults.offer_description || ''}
            onChange={(e) => setDefaults({ ...defaults, offer_description: e.target.value })}
            placeholder="Type @ to add dynamic fields."
            helperText="Text mode enabled. Use the '@' key to switch to Salesforce lookup mode to add dynamic fields."
          />
        </Row>
        {picklistRow('renewal', 'Renewal', RENEWAL_OPTIONS)}
        {picklistRow('renewal_type', 'Renewal type', RENEWAL_TYPE_OPTIONS)}
        {structRow('deadline', 'Offer acceptance deadline', 'Text', 'none')}

        {!isPartner && (
          <>
            {subHeader('Buyer country availability')}
            <Row
              label="Country codes"
              type="Text"
              align="flex-start"
              defaultValue={
                <TextField
                  value={defaults.country_codes_default || ''}
                  onChange={(e) => setDefaults({ ...defaults, country_codes_default: e.target.value })}
                  placeholder="Enter values, hit enter to add a value"
                  helperText="Press Enter to add each value"
                />
              }
            >
              {mapCombo('country_codes')}
            </Row>
          </>
        )}
      </Section>

      <Section title="Product and pricing fields">
        {picklistRow('listing', 'Listing', LISTING_DEFAULT_OPTIONS)}
        {picklistRow('payment_model', 'Payment model', PAYMENT_MODEL_OPTIONS)}
        {picklistRow('contract_start', 'Contract start', CONTRACT_START_OPTIONS)}
        {picklistRow('currency', 'Currency', CURRENCY_OPTIONS)}
        {isPartner && structRow('max_service_start_date', 'Max service start date', 'Text', 'none')}

        {!isPartner && (
          <>
            {subHeader(
              'Start on acceptance fields',
              'For contracts starting when your buyer accepts the private offer.'
            )}
            {structRow('offer_duration', 'Offer duration', 'Text', 'input', 'Enter a value')}

            {subHeader(
              'Future dated fields',
              'For contracts starting and ending on the dates you define in the private offer.'
            )}
            {structRow('start_date', 'Start date', 'Text', 'none')}
            {structRow('end_date', 'End date', 'Text', 'none')}
          </>
        )}

        {subHeader(
          'Contract dimensions',
          'Each AWS private offer can have one or more dimensions. Select the Salesforce object that stores it, then map the fields below.'
        )}
        {parentObjectRow('contract_dimension_obj', 'Salesforce object for contract dimensions', SF_LINE_ITEM_OBJECT_OPTIONS)}
        {structRow('contract_dimension_field', 'Dimension', 'Text', 'input', 'Enter a value', 'contract_dimension_obj')}
        {structRow('contract_api_name', 'API name', 'Text', 'input', 'Enter a value', 'contract_dimension_obj')}
        {structRow('contract_quantity', 'Quantity', 'Number', 'input', 'Enter a value', 'contract_dimension_obj')}
        {structRow('contract_price_per', 'Price per unit', 'Number', 'none', 'Enter a value', 'contract_dimension_obj')}

        {subHeader(
          'Usage dimensions',
          'Each listing defines its own usage dimensions. Map where usage pricing lives in Salesforce once — Tackle matches each line item to the right dimension by its name, so this scales to any number of dimensions.'
        )}
        {parentObjectRow('usage_pricing_obj', 'Salesforce object for usage pricing', SF_LINE_ITEM_OBJECT_OPTIONS)}
        <Row label="Usage dimension" align="flex-start">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', width: '100%' }}>
            {childMapCombo(
              'usage_match_key',
              'usage_pricing_obj',
              "Select the Salesforce field that identifies each line item's usage dimension. You'll match its values to your dimensions below.",
              (prev, next) => {
                // Changing the source field invalidates the value mappings + pricing
                // that were derived from the OLD field's values, so reset them.
                const hadMappings = Object.values(skuMappings).some((a) => a && a.length);
                setSkuMappings({});
                setFeeDefaults({ ...PUBLIC_LISTING_PRICES });
                // Guided hand-off: open to (re)map values against the new field —
                // on first selection, or when a change wiped out existing mappings.
                // Slight delay so the selection registers visually before the modal.
                if (next && (!prev || hadMappings)) {
                  setTimeout(() => setSkuMapOpen(true), 150);
                }
              }
            )}
            <div>
              <button
                type="button"
                disabled={!usageSourceField}
                onClick={() => setSkuMapOpen(true)}
                style={{
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  color: usageSourceField ? '#1fadad' : 'var(--color-neutral-50)',
                  fontWeight: 600,
                  cursor: usageSourceField ? 'pointer' : 'not-allowed',
                  fontSize: '12px',
                  marginTop: '4px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
              >
                Map dimension values
                {usageSourceField ? ` (${mappedSkuValues}/${totalSkuValues} mapped)` : ''}
              </button>
            </div>
          </div>
        </Row>
        <Row label="Fee amount" type="Number" align="flex-start">
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', width: '100%' }}>
            {childMapCombo('usage_fee', 'usage_pricing_obj')}
            <div>
              <button
                type="button"
                disabled={mappedSkus.length === 0}
                onClick={() => setFeePricingOpen(true)}
                style={{
                  background: 'none',
                  border: 'none',
                  padding: 0,
                  color: mappedSkus.length === 0 ? 'var(--color-neutral-50)' : '#1fadad',
                  fontWeight: 600,
                  cursor: mappedSkus.length === 0 ? 'not-allowed' : 'pointer',
                  fontSize: '12px',
                  marginTop: '4px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px'
                }}
                title={
                  mappedSkus.length === 0
                    ? 'Map dimension values first to set default pricing'
                    : undefined
                }
              >
                Set default pricing
              </button>
            </div>
          </div>
        </Row>

        {subHeader(
          'Payment schedule',
          'Lets buyers pay in installments throughout the course of their contract. Select the Salesforce object that stores the schedule line items. Tackle will first check to see if a schedule exists on the opportunity. If none are found, then a schedule will be generated if the payment schedule generator fields are mapped.'
        )}
        {parentObjectRow('payment_schedule_obj', 'Salesforce object for payment schedule', SF_LINE_ITEM_OBJECT_OPTIONS)}
        {structRow('invoice_date', 'Invoice date', 'Text', 'none', 'Enter a value', 'payment_schedule_obj')}
        {structRow('payment_amt', 'Payment amount', 'Text', 'none', 'Enter a value', 'payment_schedule_obj')}

        {subHeader(
          'Payment schedule generator',
          'Generates an installment schedule from opportunity values when no schedule exists on the opportunity. Configure how Tackle should calculate the payments and when to send the first invoice.'
        )}
        {structRow(
          'generator_val',
          labelWithTooltip('generator_val', 'Contract value', 'The Salesforce field storing the commercial value used to calculate individual installments.'),
          'Number',
          'none',
          'Enter a value'
        )}
        {picklistRow(
          'generator_val_type',
          labelWithTooltip('generator_val_type', 'Contract value type', 'How Tackle should interpret the mapped contract value when building the schedule.'),
          CONTRACT_VALUE_TYPE_OPTIONS,
          'Select a value'
        )}
        {picklistRow(
          'generator_freq',
          labelWithTooltip('generator_freq', 'Payment frequency', 'How often payments are scheduled. Spreads the contract value evenly across installments over the contract duration.'),
          GENERATOR_FREQUENCY_OPTIONS,
          'Select a value'
        )}
        {structRow(
          'generator_first_pay_date',
          labelWithTooltip('generator_first_pay_date', 'Date of first payment', 'The invoice date for the first installment. Subsequent invoices are generated relative to this date based on frequency.'),
          'Text',
          'none',
          'Enter a value'
        )}

        {showFormulaGeneratorSection && (
          <>
            {subHeader(
              'Payment schedule generator (with formula calculation)',
              'An alternative concept aligning with the Co-Sell Field Mapper. When a formula is configured, Tackle automates the contract value calculation and disables the main field dropdown.'
            )}
            <Row
              label={labelWithTooltip('generator_v2_val', 'Contract value', 'The commercial value used to calculate individual installments. Map directly, or click fx to automate the calculation from MRR or ARR.')}
              type="Number"
              defaultValue={
                <div style={{ opacity: formulaApplied ? 0.5 : 1, pointerEvents: formulaApplied ? 'none' : 'auto' }}>
                  <DefaultValueInput
                    value={formulaApplied ? '' : (defaults['generator_v2_val'] || '')}
                    onChange={(next) => setDefaults({ ...defaults, generator_v2_val: next })}
                    placeholder="Enter a value"
                  />
                </div>
              }
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', width: '100%' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%' }}>
                  <div style={{ flex: '1 1 auto', position: 'relative' }}>
                    {formulaApplied ? (
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          padding: '0 12px',
                          height: '40px',
                          borderRadius: 'var(--border-radius-base)',
                          border: '1px solid var(--color-neutral-30)',
                          backgroundColor: 'var(--color-neutral-10)',
                          color: 'var(--color-neutral-50)',
                          fontSize: '14px',
                          fontStyle: 'italic',
                          cursor: 'not-allowed',
                          userSelect: 'none',
                          width: '100%'
                        }}
                      >
                        Formula applied
                      </div>
                    ) : (
                      <ComboBox
                        options={SALESFORCE_FIELDS}
                        value={mappings['generator_v2_val'] || ''}
                        onChange={(val) => setMappings({ ...mappings, generator_v2_val: val })}
                        placeholder="Choose a field"
                        className="w-full"
                      />
                    )}
                  </div>
                  
                  <button
                    type="button"
                    onClick={() => setFormulaOpen(true)}
                    style={{
                      position: 'relative',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: '32px',
                      height: '32px',
                      borderRadius: '4px',
                      border: formulaApplied ? '1px solid var(--color-blue-70)' : '1px solid var(--color-neutral-30)',
                      backgroundColor: formulaApplied ? 'var(--color-blue-10)' : 'var(--color-neutral-0)',
                      cursor: 'pointer',
                      padding: 0
                    }}
                    title="Configure formula"
                  >
                    <span style={{ fontSize: '15px', fontWeight: 'italic', fontFamily: 'serif', color: 'var(--color-blue-90)' }}>
                      f<sub>x</sub>
                    </span>
                    {formulaApplied && (
                      <span
                        style={{
                          position: 'absolute',
                          top: '-3px',
                          right: '-3px',
                          width: '8px',
                          height: '8px',
                          borderRadius: '50%',
                          backgroundColor: 'var(--color-blue-70)',
                          border: '1.5px solid var(--color-neutral-0)'
                        }}
                      />
                    )}
                  </button>
                </div>
                {formulaApplied && (
                  <span style={{ fontSize: '12px', color: 'var(--color-neutral-50)', marginTop: '2px' }}>
                    Select the formula icon to the right to change or remove the formula.
                  </span>
                )}
              </div>
            </Row>
            {picklistRow(
              'generator_v2_freq',
              labelWithTooltip('generator_v2_freq', 'Payment frequency', 'How often payments are scheduled. Spreads the contract value evenly across installments over the contract duration.'),
              GENERATOR_FREQUENCY_OPTIONS,
              'Select a value'
            )}
            {structRow(
              'generator_v2_first_pay_date',
              labelWithTooltip('generator_v2_first_pay_date', 'Date of first payment', 'The invoice date for the first installment. Subsequent invoices are generated relative to this date based on frequency.'),
              'Text',
              'none',
              'Enter a value'
            )}
          </>
        )}

        {subHeader('Usage only', 'For contracts that will bill buyers on their usage only.')}
        {structRow('usage_end_date', 'Usage end date', 'Text', 'none')}

        {!isPartner && (
          <>
            {subHeader('Amendments', 'For contracts that are being amended.')}
            {structRow('new_service_end_date', 'New service end date', 'Text', 'none')}
          </>
        )}
      </Section>

      <Section title="End user license agreement fields">
        {structRow('eula_version', 'EULA version', 'Picklist')}
      </Section>

      {isPartner && (
        <Section title="Reseller agreement">
          {picklistRow('reseller_agreement_version', 'Reseller agreement version', asOpt(['v1', 'v2', 'v3']))}
        </Section>
      )}

      <Section title="Additional fields">
        {structRow('marketplace_fee', 'Marketplace fee', 'Text', 'input', 'Enter a value')}
      </Section>

      <Section title="Notify users" last>
        <Row
          label="Email addresses"
          type="List"
          defaultValue={
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-start' }}>
              <Tag color="gray">carson.stoltz@tackle.io</Tag>
              <Tag color="gray">karla.henriquez@appdirect.com</Tag>
            </div>
          }
        >
          {mapCombo('notify_emails')}
        </Row>
      </Section>
    </div>
  );

  /* --------------------------- Listing view ---------------------------- */

  const membership = (names: string[], key: string): ReactNode => {
    const isAll = names.length >= totalListings;
    const label = isAll ? 'All' : String(names.length);
    return (
      <span
        style={{ display: 'inline-flex', alignItems: 'center', cursor: 'default', position: 'relative' }}
        onMouseEnter={() => setHoveredCommon(key)}
        onMouseLeave={() => setHoveredCommon(null)}
      >
        {/* Listing badge — icon + count ("All" or number). Matches Figma node 1277:17767. */}
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '2px 8px',
            borderRadius: '4px',
            backgroundColor: 'var(--color-neutral-0)',
            border: '1px solid var(--color-neutral-20)',
            color: '#253858',
            fontFamily: 'var(--font-family-primary)',
            fontSize: '12px',
            fontWeight: 400,
            lineHeight: '18px'
          }}
        >
          <ListingsIcon size={16} />
          {label}
        </span>
        {hoveredCommon === key && (
          <div
            style={{
              position: 'absolute',
              bottom: '24px',
              left: 0,
              width: '260px',
              zIndex: 99,
              padding: '12px',
              borderRadius: '4px',
              backgroundColor: 'var(--color-neutral-100)',
              color: 'var(--color-neutral-0)',
              boxShadow: 'var(--elevation-400)',
              fontFamily: 'var(--font-family-primary)',
              fontSize: '12px',
              lineHeight: '20px'
            }}
          >
            <div style={{ fontWeight: 700, marginBottom: '4px' }}>
              {names.length > 1 ? 'Shared listing field' : 'Listing field'}
            </div>
            <p style={{ margin: '0 0 4px 0', color: 'var(--color-neutral-40)' }}>
              {names.length > 1 ? 'This mapping applies to these listings:' : 'This mapping applies to this listing:'}
            </p>
            <ul style={{ margin: 0, paddingLeft: '16px' }}>
              {names.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </div>
        )}
      </span>
    );
  };

  const listingRow = (row: DedupedField, showDefault = true) => {
    const { field, listings: names } = row;
    return (
      <Row
        key={field.key}
        label={
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--Neutral-Neutral-70)' }}>{field.label}</span>
            {membership(names, field.key)}
          </span>
        }
        type={field.type}
        defaultValue={
          showDefault ? (
            <DefaultValueInput
              value={listingDefaults[field.key] || ''}
              onChange={(next) => setListingDefaults({ ...listingDefaults, [field.key]: next })}
              placeholder={field.type === 'Picklist' ? 'Select a value' : 'Enter a value'}
            />
          ) : undefined
        }
      >
        <ComboBox
          options={SALESFORCE_FIELDS}
          value={listingMappings[field.key] || ''}
          onChange={(val) => setListingMappings({ ...listingMappings, [field.key]: val })}
          placeholder="Choose a field"
          className="w-full"
        />
      </Row>
    );
  };

  const registration = dedupeSection('registration');
  const additional = dedupeSection('additional');

  const listingView = (
    <div style={{ padding: '24px 48px' }}>
      <div style={{ marginBottom: '16px' }}>
        <Banner
          className="field-mapper-banner"
          variant="info"
          borderPosition="top"
          expandable={true}
          defaultExpanded={true}
          title="One setup for all AWS listings enabled in Tackle"
        >
          <p style={{ margin: 0 }}>
            Map the Salesforce field to each listing field. If a field appears on more than one of your Tackle-enabled listings, this mapping applies to all of them.
          </p>
        </Banner>
      </div>

      <Section
        title="Registration fields"
        description="Buyers complete these on the Tackle registration page."
        fieldColumnLabel="Listing field"
      >
        {registration.map((row) => listingRow(row, false))}
      </Section>

      <Section
        title="Additional fields"
        description="Support your own bookkeeping on the bookable artifact."
        fieldColumnLabel="Listing field"
        last
      >
        {additional.map((row) => listingRow(row, true))}
      </Section>
    </div>
  );

  /* --------------------------- Copy-from flow -------------------------- */

  const sourceLabel = isPartner ? 'Direct offer' : 'Partner offer';
  const sourceMappings = isPartner ? directMappings : partnerMappings;
  const sourceDefaults = isPartner ? directDefaults : partnerDefaults;

  const copyDiff = COPYABLE_OFFER_FIELDS
    // When copying INTO the Partner offer, skip fields that don't exist on that tab.
    .filter((f) => !(isPartner && PARTNER_HIDDEN_FIELDS.has(f.key)))
    .map((f) => {
    const srcMap = sourceMappings[f.key] || '';
    const srcDef = sourceDefaults[f.key] || '';
    const tgtMap = mappings[f.key] || '';
    const tgtDef = defaults[f.key] || '';
    const hasSource = srcMap !== '' || srcDef !== '';
    const changes = srcMap !== tgtMap || srcDef !== tgtDef;
    const overwrites = (tgtMap !== '' && srcMap !== tgtMap) || (tgtDef !== '' && srcDef !== tgtDef);
    return { field: f, srcMap, srcDef, tgtMap, tgtDef, hasSource, changes, overwrites };
  }).filter((d) => d.hasSource && d.changes);

  const overwriteCount = copyDiff.filter((d) => d.overwrites).length;

  const applyCopy = () => {
    const nextMap = { ...mappings };
    const nextDef = { ...defaults };
    copyDiff.forEach((d) => {
      nextMap[d.field.key] = d.srcMap;
      nextDef[d.field.key] = d.srcDef;
    });
    setMappings(nextMap);
    setDefaults(nextDef);
    setCopyOpen(false);
    setSaveAlert(
      `Copied ${copyDiff.length} field${copyDiff.length === 1 ? '' : 's'} from ${sourceLabel}${
        overwriteCount > 0 ? ` (${overwriteCount} overwritten)` : ''
      }.`
    );
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(() => setSaveAlert(null), 7000);
  };

  // Right-side drawer (design system "RightPanelLayout" / elevation 500R)
  const copyDrawer = copyOpen && (
    <>
      <div
        onClick={() => setCopyOpen(false)}
        style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,43,65,0.4)', zIndex: 100 }}
      />
      <div
        role="dialog"
        aria-label={`Copy mappings from ${sourceLabel}`}
        style={{
          position: 'fixed',
          top: 0,
          right: 0,
          height: '100vh',
          width: 'min(480px, 96vw)',
          zIndex: 101,
          backgroundColor: 'var(--color-neutral-0)',
          boxShadow: 'var(--elevation-500R)',
          display: 'flex',
          flexDirection: 'column'
        }}
      >
        <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--color-neutral-20)' }}>
          <h2 style={{ margin: '0 0 4px 0', fontSize: '18px', fontWeight: 700, color: 'var(--color-neutral-100)' }}>
            Copy from {sourceLabel}
          </h2>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--color-neutral-70)' }}>
            Copies Salesforce mappings and default values from the {sourceLabel} into this form.
          </p>
        </div>

        {overwriteCount > 0 && (
          <div style={{ padding: '16px 24px 0 24px' }}>
            <Alert
              variant="warning"
              title={`${overwriteCount} field${overwriteCount === 1 ? '' : 's'} will be overwritten`}
              description="Existing values on this form (shown struck through below) will be replaced. Review before applying."
            />
          </div>
        )}

        <div style={{ flex: '1 1 auto', overflow: 'auto', padding: '8px 24px 24px 24px' }}>
          {copyDiff.length === 0 ? (
            <p style={{ color: 'var(--color-neutral-70)', fontSize: '14px', marginTop: '16px' }}>
              Nothing to copy — the {sourceLabel} has no mappings that differ from this form.
            </p>
          ) : (
            copyDiff.map((d) => (
              <div
                key={d.field.key}
                style={{
                  padding: '12px 0',
                  borderBottom: '1px solid var(--color-neutral-20)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '4px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-neutral-100)' }}>
                    {d.field.label}
                  </span>
                  {d.overwrites && <Tag color="red">Overwrites</Tag>}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--color-neutral-70)' }}>
                  <span style={{ color: 'var(--color-neutral-50)' }}>Mapping:</span>{' '}
                  <span style={{ textDecoration: d.tgtMap && d.tgtMap !== d.srcMap ? 'line-through' : 'none' }}>
                    {d.tgtMap || '(empty)'}
                  </span>{' '}
                  → <strong>{d.srcMap || '(empty)'}</strong>
                </div>
                {(d.srcDef || d.tgtDef) && (
                  <div style={{ fontSize: '12px', color: 'var(--color-neutral-70)' }}>
                    <span style={{ color: 'var(--color-neutral-50)' }}>Default:</span>{' '}
                    <span style={{ textDecoration: d.tgtDef && d.tgtDef !== d.srcDef ? 'line-through' : 'none' }}>
                      {d.tgtDef || '(empty)'}
                    </span>{' '}
                    → <strong>{d.srcDef || '(empty)'}</strong>
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '8px',
            padding: '16px 24px',
            borderTop: '1px solid var(--color-neutral-20)'
          }}
        >
          <Button variant="secondary" size="small" onClick={() => setCopyOpen(false)}>
            Cancel
          </Button>
          <Button variant="primary" size="small" onClick={applyCopy} disabled={copyDiff.length === 0}>
            Apply{copyDiff.length > 0 ? ` (${copyDiff.length})` : ''}
          </Button>
        </div>
      </div>
    </>
  );

  // Formula Configuration drawer (repurposed from co-sell design patterns)
  const formulaDrawer = formulaOpen && (
    <>
      <div
        onClick={() => setFormulaOpen(false)}
        style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,43,65,0.4)', zIndex: 100 }}
      />
      <div
        role="dialog"
        aria-label="Configure formula"
        style={{
          position: 'fixed',
          top: 0,
          right: 0,
          height: '100vh',
          width: 'min(480px, 96vw)',
          zIndex: 101,
          backgroundColor: 'var(--color-neutral-0)',
          boxShadow: 'var(--elevation-500R)',
          display: 'flex',
          flexDirection: 'column',
          fontFamily: 'var(--font-family-primary)'
        }}
      >
        {/* Header */}
        <div style={{ padding: '20px 24px', borderBottom: '1px solid var(--color-neutral-20)' }}>
          <h2 style={{ margin: '0 0 4px 0', fontSize: '18px', fontWeight: 700, color: 'var(--color-neutral-100)' }}>
            Configure formula
          </h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', color: 'var(--color-neutral-70)' }}>
            <AWSIcon size="small" />
            <span style={{ fontWeight: 600 }}>Convert amount to total contract value</span>
          </div>
        </div>

        {/* Content */}
        <div style={{ flex: '1 1 auto', overflow: 'auto', padding: '24px' }}>
          
          {/* Info Card styled exactly like Figma */}
          <div
            style={{
              backgroundColor: 'var(--color-neutral-0)',
              border: '1px solid var(--color-neutral-20)',
              borderTop: '4px solid var(--color-blue-50)',
              borderRadius: '4px',
              padding: '16px 20px',
              marginBottom: '20px',
              display: 'flex',
              alignItems: 'flex-start',
              gap: '12px'
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '18px',
                height: '18px',
                borderRadius: '50%',
                backgroundColor: 'var(--color-blue-50)',
                color: '#ffffff',
                fontSize: '11px',
                fontWeight: 'bold',
                fontFamily: 'sans-serif',
                flexShrink: 0,
                marginTop: '1px'
              }}
            >
              i
            </div>
            <div style={{ fontWeight: 600, fontSize: '13px', lineHeight: '18px', color: 'var(--color-neutral-90)' }}>
              If you do not configure and save this formula, Tackle will use the full amount from the Salesforce field that you map to Amount as the TCV.
            </div>
          </div>

          {/* Formula Card (Green Box) */}
          <div
            style={{
              backgroundColor: '#eafaf7',
              border: '1px solid #c2f0e8',
              borderRadius: '4px',
              padding: '16px',
              marginBottom: '24px'
            }}
          >
            <div
              onClick={() => setFormulaExpanded(!formulaExpanded)}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                cursor: 'pointer',
                marginBottom: '8px'
              }}
            >
              <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--color-neutral-90)' }}>
                Formula
              </span>
              <span style={{ display: 'flex', alignItems: 'center', color: '#00875a' }}>
                {formulaExpanded ? <CollapseIcon /> : <ExpandIcon />}
              </span>
            </div>

            {/* Formula Expression */}
            <div
              style={{
                fontSize: '15px',
                fontWeight: 600,
                color: '#006644',
                fontFamily: 'var(--font-family-code)',
                marginBottom: formulaExpanded ? '16px' : 0,
                wordBreak: 'break-word',
                lineHeight: '22px'
              }}
            >
              {formulaType === 'mrr' ? (
                <span>
                  {formulaDurationSource === 'direct' 
                    ? '(MappedSalesforceField * MappedOfferDuration)' 
                    : '(MappedSalesforceField * (MappedEndDate - MappedStartDate))'}
                </span>
              ) : (
                <span>
                  {formulaDurationSource === 'direct' 
                    ? '(MappedSalesforceField * (MappedOfferDuration / 12))' 
                    : '(MappedSalesforceField * ((MappedEndDate - MappedStartDate) / 12))'}
                </span>
              )}
            </div>

            {/* Example Section */}
            {formulaExpanded && (
              <div
                style={{
                  backgroundColor: '#ffffff',
                  border: '1px solid #d1eae6',
                  borderRadius: '4px',
                  padding: '16px'
                }}
              >
                <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-neutral-100)', marginBottom: '8px' }}>
                  Example
                </div>
                
                {formulaType === 'mrr' ? (
                  <p style={{ margin: '0 0 12px 0', fontSize: '12px', color: 'var(--color-neutral-70)', lineHeight: '18px' }}>
                    Multiplying your Salesforce field value of <strong>$12,000</strong> by contract term of <strong>12 months</strong>
                    {formulaDurationSource === 'dates' && <span> (calculated dynamically from Start Date and End Date)</span>}.
                  </p>
                ) : (
                  <p style={{ margin: '0 0 12px 0', fontSize: '12px', color: 'var(--color-neutral-70)', lineHeight: '18px' }}>
                    Multiplying your Salesforce field value of <strong>$12,000</strong> by contract term of <strong>3 years (36 months)</strong>
                    {formulaDurationSource === 'dates' && <span> (calculated dynamically from Start Date and End Date)</span>}.
                  </p>
                )}

                <div
                  style={{
                    fontSize: '16px',
                    fontWeight: 700,
                    color: '#006644',
                    fontFamily: 'var(--font-family-code)',
                    marginBottom: '14px'
                  }}
                >
                  {formulaType === 'mrr' ? (
                    <span>(12,000 * 12) = $144,000</span>
                  ) : (
                    <span>(12,000 * 3) = $36,000</span>
                  )}
                </div>

                <a
                  href="https://docs.tackle.io"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    border: '1.5px solid #4f338d',
                    borderRadius: '4px',
                    padding: '4px 10px',
                    color: '#4f338d',
                    fontSize: '13px',
                    fontWeight: 600,
                    textDecoration: 'none',
                    backgroundColor: '#ffffff',
                    cursor: 'pointer'
                  }}
                >
                  <span>Learn more</span>
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    style={{ display: 'block' }}
                  >
                    <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                    <polyline points="15 3 21 3 21 9" />
                    <line x1="10" y1="14" x2="21" y2="3" />
                  </svg>
                </a>
              </div>
            )}
          </div>

          {/* Form Fields */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            
            {/* Amount calculation field */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-neutral-100)' }}>
                {formulaType === 'mrr' 
                  ? 'Amount for monthly recurring revenue calculation *' 
                  : 'Amount for annual recurring revenue calculation *'}
              </label>
              <ComboBox
                options={[
                  ...SALESFORCE_FIELDS,
                  { value: 'Opportunity > New MRR', label: 'Opportunity > New MRR' },
                  { value: 'Opportunity > New ARR', label: 'Opportunity > New ARR' }
                ]}
                value={formulaAmountField}
                onChange={(val) => setFormulaAmountField(val)}
                placeholder="Choose a field"
                className="w-full"
              />
              <span style={{ fontSize: '12px', color: 'var(--color-neutral-50)' }}>
                Select the Salesforce field that you use to track total contract value (TCV).
              </span>
            </div>

            {/* Determine offer duration from */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-neutral-100)' }}>
                Determine offer duration from *
              </label>
              <ComboBox
                options={[
                  { value: 'direct', label: 'Mapped Offer duration field' },
                  { value: 'dates', label: 'Calculated from Start & End dates' }
                ]}
                value={
                  formulaDurationSource === 'direct'
                    ? 'Mapped Offer duration field'
                    : 'Calculated from Start & End dates'
                }
                onChange={(val) => {
                  if (val === 'Mapped Offer duration field') {
                    setFormulaDurationSource('direct');
                  } else {
                    setFormulaDurationSource('dates');
                  }
                }}
                placeholder="Select duration source"
                className="w-full"
              />
              <span style={{ fontSize: '12px', color: 'var(--color-neutral-50)' }}>
                Specify how Tackle should identify the contract duration for total contract value calculations.
              </span>
            </div>

            {/* Offer duration field or Start/End dates */}
            {formulaDurationSource === 'direct' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <label style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-neutral-100)' }}>
                  Offer duration *
                </label>
                <div style={{ pointerEvents: 'none', opacity: 0.7 }}>
                  <ComboBox
                    options={SALESFORCE_FIELDS}
                    value={formulaDurationField}
                    onChange={(val) => setFormulaDurationField(val)}
                    placeholder="Choose a field"
                    className="w-full"
                  />
                </div>
                <span style={{ fontSize: '12px', color: 'var(--color-neutral-50)' }}>
                  Select the Salesforce field that has the amount on your opportunity.
                </span>
              </div>
            ) : (
              <>
                <div style={{ display: 'flex', gap: '12px', width: '100%' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', flex: 1 }}>
                    <label style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-neutral-100)' }}>
                      Start date *
                    </label>
                    <div style={{ pointerEvents: 'none', opacity: 0.7 }}>
                      <ComboBox
                        options={SALESFORCE_FIELDS}
                        value="Opportunity > Start Date"
                        onChange={() => {}}
                        placeholder="Choose a field"
                        className="w-full"
                      />
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', flex: 1 }}>
                    <label style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-neutral-100)' }}>
                      End date *
                    </label>
                    <div style={{ pointerEvents: 'none', opacity: 0.7 }}>
                      <ComboBox
                        options={SALESFORCE_FIELDS}
                        value="Opportunity > End Date"
                        onChange={() => {}}
                        placeholder="Choose a field"
                        className="w-full"
                      />
                    </div>
                  </div>
                </div>
                <span style={{ fontSize: '12px', color: 'var(--color-neutral-50)', marginTop: '-10px' }}>
                  Tackle will automatically compute the contract term in months from these mapped date fields.
                </span>
              </>
            )}

            {/* What does the amount represent? */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              <label style={{ fontSize: '13px', fontWeight: 700, color: 'var(--color-neutral-100)' }}>
                What does the amount represent? *
              </label>
              <ComboBox
                options={[
                  { value: 'Monthly Recurring Revenue (MRR)', label: 'Monthly Recurring Revenue (MRR)' },
                  { value: 'Annual Recurring Revenue (ARR)', label: 'Annual Recurring Revenue (ARR)' }
                ]}
                value={
                  formulaType === 'arr'
                    ? 'Annual Recurring Revenue (ARR)'
                    : 'Monthly Recurring Revenue (MRR)'
                }
                onChange={(val) => {
                  if (val === 'Annual Recurring Revenue (ARR)') {
                    setFormulaType('arr');
                  } else {
                    setFormulaType('mrr');
                  }
                }}
                placeholder="Select field interpretation"
                className="w-full"
              />
              <span style={{ fontSize: '12px', color: 'var(--color-neutral-50)' }}>
                Select the Salesforce field that has the amount on your opportunity.
              </span>
            </div>

          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '16px 24px',
            borderTop: '1px solid var(--color-neutral-20)'
          }}
        >
          <div>
            {formulaApplied && (
              <Button
                variant="secondary"
                size="small"
                onClick={() => {
                  setFormulaApplied(false);
                  setFormulaOpen(false);
                }}
                style={{ color: 'var(--color-red-70)', borderColor: 'var(--color-red-40)' }}
              >
                Remove formula
              </Button>
            )}
          </div>
          <div style={{ display: 'flex', gap: '8px' }}>
            <Button variant="secondary" size="small" onClick={() => setFormulaOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="small"
              onClick={() => {
                setFormulaApplied(true);
                setFormulaOpen(false);
                setSaveAlert('Formula calculation successfully saved!');
                window.scrollTo({ top: 0, behavior: 'smooth' });
                setTimeout(() => setSaveAlert(null), 5000);
              }}
            >
              Save
            </Button>
          </div>
        </div>
      </div>
    </>
  );

  const applySkuMap = () => {
    setSkuMapOpen(false);
    setSaveAlert('Dimension value mappings applied successfully!');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(() => setSaveAlert(null), 5000);
  };

  const applyFeePricing = () => {
    setFeePricingOpen(false);
    setSaveAlert('Default pricing applied successfully!');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setTimeout(() => setSaveAlert(null), 5000);
  };

  const skuMapModal = skuMapOpen && (
    <>
      <div
        onClick={() => setSkuMapOpen(false)}
        style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,43,65,0.4)', zIndex: 100 }}
      />
      <div
        role="dialog"
        aria-label="Map picklist values"
        style={{
          position: 'fixed',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          width: 'min(720px, 94vw)',
          maxHeight: '90vh',
          overflowY: 'auto',
          zIndex: 101,
          backgroundColor: 'var(--color-neutral-0)',
          borderRadius: 'var(--border-radius-base)',
          boxShadow: 'var(--elevation-400)',
          display: 'flex',
          flexDirection: 'column'
        }}
      >
        {/* Header */}
        <div style={{ padding: '20px 24px 0 24px' }}>
          <h2
            style={{
              margin: '0 0 4px 0',
              fontSize: '18px',
              fontWeight: 700,
              color: 'var(--color-neutral-100)',
              fontFamily: 'var(--font-family-primary)'
            }}
          >
            Map picklist values
          </h2>
          <p
            style={{
              margin: 0,
              fontSize: '13px',
              color: 'var(--color-neutral-70)',
              fontFamily: 'var(--font-family-primary)'
            }}
          >
            From Salesforce to AWS Marketplace
          </p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', padding: '16px 24px' }}>
        {/* Field Header Block — arrow between the two boxes signals the mapping direction */}
        <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-end' }}>
          <div style={{ flex: 1 }}>
            <label
              style={{
                display: 'block',
                fontSize: '12px',
                fontWeight: 600,
                color: 'var(--color-neutral-70)',
                marginBottom: '6px',
                fontFamily: 'var(--font-family-primary)'
              }}
            >
              Salesforce field
            </label>
            <div
              style={{
                padding: '8px 12px',
                backgroundColor: 'var(--color-neutral-10)',
                border: '1px solid var(--color-neutral-30)',
                borderRadius: 'var(--border-radius-base)',
                fontSize: '14px',
                color: 'var(--color-neutral-80)',
                fontFamily: 'var(--font-family-primary)',
                fontWeight: 600
              }}
            >
              {usageSourceLeaf || 'Not selected'}
            </div>
          </div>
          <div
            style={{
              flexShrink: 0,
              display: 'flex',
              alignItems: 'center',
              height: '38px',
              color: 'var(--color-neutral-90)'
            }}
            aria-hidden="true"
          >
            <ArrowRightIcon size="small" />
          </div>
          <div style={{ flex: 1 }}>
            <label
              style={{
                display: 'block',
                fontSize: '12px',
                fontWeight: 600,
                color: 'var(--color-neutral-70)',
                marginBottom: '6px',
                fontFamily: 'var(--font-family-primary)'
              }}
            >
              AWS Marketplace field
            </label>
            <div
              style={{
                padding: '8px 12px',
                backgroundColor: 'var(--color-neutral-10)',
                border: '1px solid var(--color-neutral-30)',
                borderRadius: 'var(--border-radius-base)',
                fontSize: '14px',
                color: 'var(--color-neutral-80)',
                fontFamily: 'var(--font-family-primary)',
                fontWeight: 600
              }}
            >
              Usage dimension
            </div>
          </div>
        </div>

        <Banner
          className="field-mapper-banner"
          variant="info"
          borderPosition="top"
          expandable
          defaultExpanded
          title="Map each Salesforce value to its usage dimension"
        >
          Pick the AWS Marketplace usage dimension each Salesforce value represents. One value can map to the
          same dimension on more than one listing.
        </Banner>

        {/* Section Header Shaded Bar */}
        <div
          style={{
            display: 'flex',
            backgroundColor: 'var(--color-neutral-10)',
            borderTop: '1px solid var(--color-neutral-30)',
            borderBottom: '1px solid var(--color-neutral-30)',
            padding: '10px 16px',
            margin: '0 -24px'
          }}
        >
          <div
            style={{
              width: '40%',
              fontSize: '13px',
              fontWeight: 700,
              color: 'var(--color-neutral-90)',
              fontFamily: 'var(--font-family-primary)'
            }}
          >
            Salesforce values
          </div>
          <div
            style={{
              width: '60%',
              fontSize: '13px',
              fontWeight: 700,
              color: 'var(--color-neutral-90)',
              fontFamily: 'var(--font-family-primary)'
            }}
          >
            AWS Marketplace values
          </div>
        </div>

        {/* When the source field isn't Product Code, we don't have that field's
            distinct values in the prototype — surface the real behavior instead. */}
        {!usageSourceIsProductCode && (
          <div
            style={{
              padding: '16px',
              fontSize: '13px',
              color: 'var(--color-neutral-70)',
              fontFamily: 'var(--font-family-primary)',
              backgroundColor: 'var(--color-neutral-10)',
              border: '1px dashed var(--color-neutral-30)',
              borderRadius: 'var(--border-radius-base)'
            }}
          >
            {usageSourceLeaf
              ? `The distinct values of “${usageSourceLeaf}” will appear here for you to map.`
              : 'Select a Salesforce field for Usage dimension first — its values will appear here for you to map.'}
          </div>
        )}

        {/* Mapping Rows */}
        {usageSourceIsProductCode && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {DEFAULT_SKU_ROWS.map((row) => {
            const currentVals = skuMappings[row.sfdcCode] || [];
            return (
              <div
                key={row.sfdcCode}
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  padding: '4px 0'
                }}
              >
                {/* Left side: Salesforce Value */}
                <div
                  style={{
                    width: '40%',
                    fontSize: '13px',
                    color: 'var(--color-neutral-90)',
                    fontFamily: 'var(--font-family-primary)',
                    fontWeight: 500,
                    paddingRight: '12px',
                    paddingTop: '8px'
                  }}
                >
                  {row.sfdcCode}
                </div>

                {/* Right side: Tackle Target (multi-select — a code can map to the
                    same dimension on more than one listing) */}
                <div style={{ width: '60%' }}>
                  <SkuMultiSelect
                    values={currentVals}
                    onChange={(vals) => setSkuMappings({ ...skuMappings, [row.sfdcCode]: vals })}
                    placeholder="Choose dimensions"
                  />
                </div>
              </div>
            );
          })}
        </div>
        )}
        </div>

        {/* Footer — sticky to the bottom of the modal while the body scrolls */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '8px',
            padding: '16px 24px',
            borderTop: '1px solid var(--color-neutral-20)',
            position: 'sticky',
            bottom: 0,
            backgroundColor: 'var(--color-neutral-0)',
            borderBottomLeftRadius: 'var(--border-radius-base)',
            borderBottomRightRadius: 'var(--border-radius-base)',
            zIndex: 1
          }}
        >
          <Button variant="secondary" size="small" onClick={() => setSkuMapOpen(false)}>
            Cancel
          </Button>
          <Button variant="primary" size="small" onClick={applySkuMap}>
            Apply
          </Button>
        </div>
      </div>
    </>
  );

  const feePricingModal = feePricingOpen && (
    <>
      <div
        onClick={() => setFeePricingOpen(false)}
        style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,43,65,0.4)', zIndex: 100 }}
      />
      <div
        role="dialog"
        aria-label="Set default pricing"
        style={{
          position: 'fixed',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          width: 'min(620px, 94vw)',
          maxHeight: '90vh',
          overflowY: 'auto',
          zIndex: 101,
          backgroundColor: 'var(--color-neutral-0)',
          borderRadius: 'var(--border-radius-base)',
          boxShadow: 'var(--elevation-400)',
          display: 'flex',
          flexDirection: 'column'
        }}
      >
        {/* Header */}
        <div style={{ padding: '20px 24px 0 24px' }}>
          <h2
            style={{
              margin: '0 0 4px 0',
              fontSize: '18px',
              fontWeight: 700,
              color: 'var(--color-neutral-100)',
              fontFamily: 'var(--font-family-primary)'
            }}
          >
            Set default pricing
          </h2>
          <p
            style={{
              margin: 0,
              fontSize: '13px',
              color: 'var(--color-neutral-70)',
              fontFamily: 'var(--font-family-primary)',
              lineHeight: '1.4'
            }}
          >
            Set a fallback fee amount for each mapped usage dimension
          </p>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', padding: '16px 24px 24px 24px' }}>
          {/* Field Header Block */}
          <div style={{ display: 'flex', gap: '24px' }}>
            <div style={{ flex: 1 }}>
              <label
                style={{
                  display: 'block',
                  fontSize: '12px',
                  fontWeight: 600,
                  color: 'var(--color-neutral-70)',
                  marginBottom: '6px',
                  fontFamily: 'var(--font-family-primary)'
                }}
              >
                AWS Marketplace field
              </label>
              <div
                style={{
                  padding: '8px 12px',
                  backgroundColor: 'var(--color-neutral-10)',
                  border: '1px solid var(--color-neutral-30)',
                  borderRadius: 'var(--border-radius-base)',
                  fontSize: '14px',
                  color: 'var(--color-neutral-80)',
                  fontFamily: 'var(--font-family-primary)',
                  fontWeight: 600
                }}
              >
                Usage dimension
              </div>
            </div>
          </div>

          {/* Info Banner: 24px gap above and below, 14px text size */}
          <div style={{ marginTop: '24px', marginBottom: '24px', fontSize: '14px' }}>
            <Banner
              className="default-pricing-banner"
              variant="info"
              borderPosition="top"
              title="Pricing defaults to the public list price. Any change overrides it."
            />
          </div>

          {/* Section Header Shaded Bar */}
          <div
            style={{
              display: 'flex',
              backgroundColor: 'var(--color-neutral-10)',
              borderTop: '1px solid var(--color-neutral-30)',
              borderBottom: '1px solid var(--color-neutral-30)',
              padding: '10px 16px',
              margin: '0 -24px'
            }}
          >
            <div
              style={{
                width: '60%',
                fontSize: '13px',
                fontWeight: 700,
                color: 'var(--color-neutral-90)',
                fontFamily: 'var(--font-family-primary)'
              }}
            >
              AWS Marketplace values
            </div>
            <div
              style={{
                width: '40%',
                fontSize: '13px',
                fontWeight: 700,
                color: 'var(--color-neutral-90)',
                fontFamily: 'var(--font-family-primary)'
              }}
            >
              Default value
            </div>
          </div>

          {/* Pricing Rows — only the AWS SKUs that have been mapped */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {mappedSkus.map((sku) => (
              <div
                key={sku}
                style={{ display: 'flex', alignItems: 'center', padding: '4px 0' }}
              >
                <div
                  style={{
                    width: '60%',
                    fontSize: '13px',
                    color: 'var(--color-neutral-90)',
                    fontFamily: 'var(--font-family-primary)',
                    fontWeight: 500,
                    paddingRight: '12px'
                  }}
                >
                  {skuTargetLabel(sku)}
                </div>
                <div style={{ width: '40%' }}>
                  <TextField
                    value={feeDefaults[sku] !== undefined ? feeDefaults[sku] : (PUBLIC_LISTING_PRICES[sku] || '')}
                    onChange={(e) => setFeeDefaults({ ...feeDefaults, [sku]: e.target.value })}
                    placeholder="Enter a value"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Footer — sticky to the bottom of the modal while the body scrolls */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '8px',
            padding: '16px 24px',
            borderTop: '1px solid var(--color-neutral-20)',
            position: 'sticky',
            bottom: 0,
            backgroundColor: 'var(--color-neutral-0)',
            borderBottomLeftRadius: 'var(--border-radius-base)',
            borderBottomRightRadius: 'var(--border-radius-base)',
            zIndex: 1
          }}
        >
          <Button variant="secondary" size="small" onClick={() => setFeePricingOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="secondary"
            size="small"
            disabled={!hasFeeOverride}
            onClick={() => setFeeDefaults({ ...PUBLIC_LISTING_PRICES })}
          >
            Reset
          </Button>
          <Button variant="primary" size="small" onClick={applyFeePricing}>
            Apply
          </Button>
        </div>
      </div>
    </>
  );

  /* ------------------------------ Render ------------------------------- */

  if (activeSettingsTab !== 'field-mapper') {
    return (
      <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '0 32px 32px 32px' }}>
        <div style={{ marginBottom: '32px' }}>
          <h1
            style={{
              margin: '0 0 4px 0',
              fontFamily: 'var(--font-family-primary)',
              fontSize: '40px',
              fontWeight: 300,
              lineHeight: '60px',
              color: 'var(--color-neutral-100)'
            }}
          >
            Account settings
          </h1>
          <p
            style={{
              margin: 0,
              fontFamily: 'var(--font-family-primary)',
              fontSize: '16px',
              lineHeight: '24px',
              color: 'var(--color-neutral-100)'
            }}
          >
            Setup and maintain your Tackle environment.
          </p>
        </div>

        <Tabs
          variant="platform"
          items={ACCOUNT_SETTINGS_TABS}
          activeTab={activeSettingsTab}
          onTabChange={setActiveSettingsTab}
        />

        <div
          style={{
            marginTop: '24px',
            padding: '40px',
            textAlign: 'center',
            backgroundColor: 'var(--color-neutral-0)',
            borderRadius: 'var(--border-radius-base)',
            border: '1px solid var(--color-neutral-20)',
            color: 'var(--color-neutral-50)'
          }}
        >
          <HelpIcon size="large" style={{ color: 'var(--color-neutral-50)', marginBottom: '16px' }} />
          <h3 style={{ margin: '0 0 8px 0', color: 'var(--color-neutral-90)' }}>Placeholder account settings tab</h3>
          <p style={{ margin: 0, fontSize: '14px' }}>
            This tab is simulated as page framing. Switch back to <strong>Field mapper</strong> to explore the
            prototype.
          </p>
          <Button variant="secondary" style={{ marginTop: '16px' }} onClick={() => setActiveSettingsTab('field-mapper')}>
            Back to Field mapper
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: '1200px', margin: '0 auto', padding: '0 32px 32px 32px' }}>
      {/* Page header */}
      <div style={{ marginBottom: '32px' }}>
        <h1
          style={{
            margin: '0 0 4px 0',
            fontFamily: 'var(--font-family-primary)',
            fontSize: '40px',
            fontWeight: 300,
            lineHeight: '60px',
            color: 'var(--color-neutral-100)'
          }}
        >
          Account settings
        </h1>
        <p
          style={{
            margin: 0,
            fontFamily: 'var(--font-family-primary)',
            fontSize: '16px',
            lineHeight: '24px',
            color: 'var(--color-neutral-100)'
          }}
        >
          Setup and maintain your Tackle environment.
        </p>
      </div>

      {/* Account settings tabs */}
      <Tabs
        variant="platform"
        items={ACCOUNT_SETTINGS_TABS}
        activeTab={activeSettingsTab}
        onTabChange={setActiveSettingsTab}
      />

      <p
        style={{
          margin: '24px 0',
          fontFamily: 'var(--font-family-primary)',
          fontSize: '16px',
          lineHeight: '24px',
          color: 'var(--color-neutral-100)'
        }}
      >
        Map Co-Sell and marketplace offers fields to Salesforce.
      </p>

      {saveAlert && (
        <div style={{ marginBottom: '24px' }}>
          <Alert variant="success" title="Done" description={saveAlert} />
        </div>
      )}

      <div style={{ ...CARD, boxShadow: 'var(--elevation-100)' }}>
        {/* Scope 1 — Tackle object */}
        <div style={{ display: 'flex', alignItems: 'stretch', gap: '24px', paddingTop: '8px' }}>
          <div
            style={{
              width: '200px',
              flexShrink: 0,
              display: 'flex',
              alignItems: 'center',
              paddingLeft: '24px',
              borderBottom: '1px solid rgba(0, 0, 0, 0.12)',
              fontFamily: 'var(--font-family-primary)',
              fontSize: '16px',
              fontWeight: 700,
              lineHeight: '24px',
              color: 'var(--color-neutral-100)'
            }}
          >
            Tackle objects
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <Tabs variant="platform" items={TACKLE_OBJECT_TABS} activeTab={tackleObject} onTabChange={setTackleObject} />
          </div>
        </div>

        {/* Guidance for the whole mapper, directly under the object tabs */}
        <div style={{ padding: '24px 24px 0 24px' }}>
          <Banner
            className="field-mapper-banner"
            variant="info"
            borderPosition="top"
            expandable
            defaultExpanded
            title="Tackle tips for mapping private offer fields to Salesforce fields:"
          >
            <ul style={{ margin: 0, paddingLeft: '20px' }}>
              <li>
                You can map any fields required and not required by your cloud partners to any of your Salesforce
                opportunity or quote fields
              </li>
              <li>
                Additional fields not used by your cloud partners are required by Tackle for sending order notifications
              </li>
            </ul>
          </Banner>
        </div>

        {/* Scope 2 — cloud */}
        <div style={{ padding: '24px 24px 0 24px' }}>
          <Tabs variant="platform" items={CLOUD_TABS} activeTab={activeCloud} onTabChange={setActiveCloud} />
        </div>

        {activeCloud !== 'aws' || tackleObject !== 'offers' ? (
          <div style={{ padding: '48px 24px', textAlign: 'center', color: 'var(--color-neutral-50)' }}>
            <WarningIcon size="large" style={{ color: 'var(--color-yellow-40)', marginBottom: '16px' }} />
            <h3 style={{ margin: '0 0 8px 0', color: 'var(--color-neutral-90)' }}>Prototype focus: AWS Marketplace offers</h3>
            <p style={{ margin: 0, fontSize: '14px' }}>
              Select <strong>Offers</strong> and <strong>AWS</strong> to explore the 3-tab field mapper.
            </p>
          </div>
        ) : (
          <>
            {/* Scope 3 — offer type (extra indent vs. the cloud tabs above, matching V1) */}
            <div style={{ padding: '24px 48px 0 48px' }}>
              <Tabs variant="platform" items={OFFER_TABS} activeTab={tab} onTabChange={setTab} />
            </div>

            {/* Draft status — aligns with the level-3 tabs */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '24px 48px 0 48px' }}>
              <Tag color="gray">Draft</Tag>
              <span
                style={{
                  fontFamily: 'var(--font-family-primary)',
                  fontSize: '12px',
                  lineHeight: '20px',
                  color: 'var(--color-neutral-100)'
                }}
              >
                {lastSavedLabel()}
              </span>
            </div>

            {tab === 'listing' ? listingView : offerView}

            {/* Sticky action bar — floats at the bottom of the viewport while scrolling,
                then settles flush into the bottom of the card when you reach the end. */}
            <div
              style={{
                position: 'sticky',
                bottom: 0,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '8px',
                padding: '12px 24px',
                backgroundColor: 'var(--color-neutral-0)',
                borderTop: '1px solid var(--color-neutral-20)',
                borderBottomLeftRadius: 'var(--border-radius-base)',
                borderBottomRightRadius: 'var(--border-radius-base)',
                zIndex: 20
              }}
            >
              <div>
                {tab !== 'listing' && (
                  <Button variant="secondary" size="small" onClick={() => setCopyOpen(true)}>
                    Copy from {sourceLabel}
                  </Button>
                )}
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <Button variant="secondary" size="small">
                  Cancel
                </Button>
                <Button variant="secondary" size="small">
                  Save as draft
                </Button>
                <Button variant="primary" size="small">
                  Publish
                </Button>
              </div>
            </div>
          </>
        )}
      </div>

      {copyDrawer}
      {formulaDrawer}
      {skuMapModal}
      {feePricingModal}
    </div>
  );
}
