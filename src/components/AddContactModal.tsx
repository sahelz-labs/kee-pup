import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { ContactCategory, OccasionType } from '../types';

interface AddContactModalProps {
  open: boolean;
  initialCategory: ContactCategory;
  allowCategorySwitch: boolean;
  onClose: () => void;
  onCreatePersonal: (payload: {
    name: string;
    relationship: string;
    importantDate: string;
    importantDateLabel: string;
    importantDateYear: string;
    occasionType: OccasionType;
    memories: string;
    phone: string;
    email: string;
    socialMedia: string;
    giftIdeas: string;
    location: string;
  }) => Promise<void>;
  onCreateBusiness: (payload: {
    name: string;
    businessName: string;
    relationship: string;
    importantDate: string;
    importantDateLabel: string;
    importantDateYear: string;
    occasionType: OccasionType;
    businessNotes: string;
    phone: string;
    email: string;
    channels: string;
    accountTier: string;
  }) => Promise<void>;
}

const OCCASION_TYPES: OccasionType[] = [
  'Birthday',
  'Anniversary',
  'Wedding',
  'Graduation',
  'Promotion',
  'Customer Milestone',
  'Other',
];

export const AddContactModal: React.FC<AddContactModalProps> = ({
  open,
  initialCategory,
  allowCategorySwitch,
  onClose,
  onCreatePersonal,
  onCreateBusiness,
}) => {
  const [category, setCategory] = useState<ContactCategory>(initialCategory);
  const [name, setName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [relationship, setRelationship] = useState('');
  const [month, setMonth] = useState('12');
  const [day, setDay] = useState('15');
  const [year, setYear] = useState('');
  const [occasionType, setOccasionType] = useState<OccasionType>('Birthday');
  const [notes, setNotes] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [socialOrChannels, setSocialOrChannels] = useState('');
  const [extraField, setExtraField] = useState('');
  const [location, setLocation] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setCategory(initialCategory);
    setName('');
    setBusinessName('');
    setRelationship(initialCategory === 'personal' ? 'Friend' : 'Client');
    setMonth('12');
    setDay('15');
    setYear('');
    setOccasionType('Birthday');
    setNotes('');
    setPhone('');
    setEmail('');
    setSocialOrChannels('');
    setExtraField(initialCategory === 'personal' ? '' : 'Active');
    setLocation('');
    setError(null);
  }, [open, initialCategory]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please enter a name.');
      return;
    }
    const mm = month.padStart(2, '0');
    const dd = day.padStart(2, '0');
    const importantDate = `${mm}-${dd}`;
    setSaving(true);
    setError(null);
    try {
      if (category === 'personal') {
        await onCreatePersonal({
          name: name.trim(),
          relationship: relationship.trim() || 'Friend',
          importantDate,
          importantDateLabel: occasionType,
          importantDateYear: year.trim(),
          occasionType,
          memories: notes.trim(),
          phone: phone.trim(),
          email: email.trim(),
          socialMedia: socialOrChannels.trim(),
          giftIdeas: extraField.trim(),
          location: location.trim(),
        });
      } else {
        await onCreateBusiness({
          name: name.trim(),
          businessName: businessName.trim(),
          relationship: relationship.trim() || 'Client',
          importantDate,
          importantDateLabel: occasionType,
          importantDateYear: year.trim(),
          occasionType,
          businessNotes: notes.trim(),
          phone: phone.trim(),
          email: email.trim(),
          channels: socialOrChannels.trim(),
          accountTier: extraField.trim() || 'Active',
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save contact.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl w-full max-w-xl max-h-[92vh] sm:max-h-[90vh] flex flex-col overflow-hidden shadow-xl">
        <div className="sm:hidden flex justify-center pt-2.5 pb-1">
          <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-display text-lg font-semibold text-slate-900">
            Add {category === 'personal' ? 'Personal Contact' : 'Business Contact'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4">
          {allowCategorySwitch && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Database Category
              </label>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => {
                    setCategory('personal');
                    setRelationship('Friend');
                    setExtraField('');
                  }}
                  className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    category === 'personal'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Personal (Friends &amp; Family)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCategory('business');
                    setRelationship('Client');
                    setExtraField('Active');
                  }}
                  className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    category === 'business'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600'
                  }`}
                >
                  Business (Clients &amp; Customers)
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {category === 'personal' ? 'Full Name' : 'Contact Name'}
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={category === 'personal' ? 'e.g. John Adeyemi' : 'e.g. Clara Bennett'}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>

            {category === 'business' ? (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Business / Company Name
                </label>
                <input
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder="e.g. Northstar Studio"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Location</label>
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  placeholder="e.g. London, UK"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Relationship</label>
              <input
                type="text"
                required
                value={relationship}
                onChange={(e) => setRelationship(e.target.value)}
                placeholder={
                  category === 'personal'
                    ? 'Childhood Friend, Sister, Partner'
                    : 'Client, Customer, Partner'
                }
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Primary Occasion Type
              </label>
              <select
                value={occasionType}
                onChange={(e) => setOccasionType(e.target.value as OccasionType)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              >
                {OCCASION_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Month</label>
              <select
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              >
                {[
                  ['01', 'January'],
                  ['02', 'February'],
                  ['03', 'March'],
                  ['04', 'April'],
                  ['05', 'May'],
                  ['06', 'June'],
                  ['07', 'July'],
                  ['08', 'August'],
                  ['09', 'September'],
                  ['10', 'October'],
                  ['11', 'November'],
                  ['12', 'December'],
                ].map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Day</label>
              <select
                value={day}
                onChange={(e) => setDay(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700 tabular-nums"
              >
                {Array.from({ length: 31 }, (_, idx) => {
                  const d = String(idx + 1).padStart(2, '0');
                  return (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  );
                })}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Year (optional)
              </label>
              <input
                type="text"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                placeholder="e.g. 1994"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700 tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {category === 'personal'
                ? 'Personal Memories / What Makes Them Special'
                : 'Business Notes / Customer Preferences'}
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                category === 'personal'
                  ? 'We grew up together and attended the same secondary school...'
                  : 'Prefers concise quarterly check-ins and morning coffee meetings...'
              }
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+1 555 0192"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {category === 'personal' ? 'Social Media' : 'Channels'}
              </label>
              <input
                type="text"
                value={socialOrChannels}
                onChange={(e) => setSocialOrChannels(e.target.value)}
                placeholder={category === 'personal' ? '@handle / IG' : 'Email, LinkedIn'}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {category === 'personal' ? 'Gift Ideas (Profile Detail)' : 'Account Tier (Profile Detail)'}
            </label>
            <input
              type="text"
              value={extraField}
              onChange={(e) => setExtraField(e.target.value)}
              placeholder={
                category === 'personal'
                  ? 'e.g. Vinyl records, single-origin coffee'
                  : 'e.g. VIP Retainer, Key Account'
              }
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
            />
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Contact'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
