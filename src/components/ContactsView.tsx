import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Briefcase,
  Check,
  Download,
  Edit3,
  Heart,
  Plus,
  Search,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import type {
  BusinessContact,
  CategoryMode,
  ContactCategory,
  NavSection,
  PersonalContact,
} from '../types';
import { formatMonthDayFull } from '../utils/dates';

interface ContactsViewProps {
  categoryMode: CategoryMode;
  personalContacts: PersonalContact[];
  businessContacts: BusinessContact[];
  onOpenAddContact: (category: ContactCategory) => void;
  onSelectContact: (category: ContactCategory, id: string) => void;
  onUpdatePersonal: (contact: PersonalContact) => Promise<void>;
  onUpdateBusiness: (contact: BusinessContact) => Promise<void>;
  onDeleteContact: (category: ContactCategory, id: string) => Promise<void>;
  onImportContacts?: (
    category: ContactCategory,
    rows: Array<{
      name: string;
      relationship: string;
      importantDate: string;
      importantDateLabel?: string;
      email?: string;
      phone?: string;
      notes?: string;
      businessName?: string;
    }>,
  ) => Promise<number>;
  onNavigate: (section: NavSection) => void;
}

type SortKey = 'name' | 'relationship' | 'date';
type SortDir = 'asc' | 'desc';

export const ContactsView: React.FC<ContactsViewProps> = ({
  categoryMode,
  personalContacts,
  businessContacts,
  onOpenAddContact,
  onSelectContact,
  onUpdatePersonal,
  onUpdateBusiness,
  onDeleteContact,
  onImportContacts,
  onNavigate,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importing, setImporting] = useState(false);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);
  const isNativeMobile =
    typeof window !== 'undefined' &&
    Boolean((window as unknown as { ReactNativeWebView?: unknown }).ReactNativeWebView);

  const [tableScope, setTableScope] = useState<'both' | ContactCategory>(
    categoryMode === 'personal'
      ? 'personal'
      : categoryMode === 'business'
        ? 'business'
        : 'both',
  );
  const [search, setSearch] = useState('');
  const [relationshipFilter, setRelationshipFilter] = useState('all');
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const [sortDir, setSortDir] = useState<SortDir>('asc');

  useEffect(() => {
    if (!isNativeMobile || !onImportContacts) return;
    const win = window as unknown as {
      __keepupNativeContactsImport?: (
        rows: Array<{
          name: string;
          relationship?: string;
          importantDate?: string;
          email?: string;
          phone?: string;
        }>,
      ) => Promise<void>;
    };
    win.__keepupNativeContactsImport = async (rows) => {
      setImporting(true);
      try {
        const targetCat: ContactCategory =
          tableScope === 'business' || categoryMode === 'business' ? 'business' : 'personal';
        const normalized = rows.map((r) => ({
          name: r.name,
          relationship: r.relationship || (targetCat === 'business' ? 'Client' : 'Friend'),
          importantDate: r.importantDate || '01-01',
          email: r.email || '',
          phone: r.phone || '',
        }));
        const count = await onImportContacts(targetCat, normalized);
        setImportFeedback(`Imported ${count} phone contact${count === 1 ? '' : 's'} into ${targetCat}.`);
      } catch (err) {
        setImportFeedback(err instanceof Error ? err.message : 'Phone import failed.');
      } finally {
        setImporting(false);
      }
    };
    return () => {
      delete win.__keepupNativeContactsImport;
    };
  }, [isNativeMobile, onImportContacts, tableScope, categoryMode]);

  // Inline row editing state
  const [editingRow, setEditingRow] = useState<{
    category: ContactCategory;
    id: string;
    name: string;
    businessName: string;
    relationship: string;
    importantDate: string;
    importantDateLabel: string;
    notes: string;
    phone: string;
    email: string;
    socialOrChannels: string;
  } | null>(null);
  const [savingRow, setSavingRow] = useState(false);

  const showPersonalTable =
    categoryMode === 'personal' ||
    ((categoryMode === 'both' || categoryMode === 'unset') &&
      (tableScope === 'both' || tableScope === 'personal'));

  const showBusinessTable =
    categoryMode === 'business' ||
    ((categoryMode === 'both' || categoryMode === 'unset') &&
      (tableScope === 'both' || tableScope === 'business'));

  const q = search.trim().toLowerCase();

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const allRelationships = Array.from(
    new Set([
      ...(showPersonalTable ? personalContacts.map((c) => c.relationship) : []),
      ...(showBusinessTable ? businessContacts.map((c) => c.relationship) : []),
    ]),
  ).filter(Boolean);

  const sortContacts = <T extends { name: string; relationship: string; importantDate: string }>(
    list: T[],
  ) => {
    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'name') cmp = a.name.localeCompare(b.name);
      else if (sortKey === 'relationship') cmp = a.relationship.localeCompare(b.relationship);
      else cmp = a.importantDate.localeCompare(b.importantDate);
      return sortDir === 'asc' ? cmp : -cmp;
    });
  };

  const filteredPersonal = sortContacts(
    personalContacts.filter((c) => {
      if (relationshipFilter !== 'all' && c.relationship !== relationshipFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.relationship.toLowerCase().includes(q) ||
        c.memories.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.socialMedia.toLowerCase().includes(q)
      );
    }),
  );

  const filteredBusiness = sortContacts(
    businessContacts.filter((c) => {
      if (relationshipFilter !== 'all' && c.relationship !== relationshipFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.businessName.toLowerCase().includes(q) ||
        c.relationship.toLowerCase().includes(q) ||
        c.businessNotes.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.channels.toLowerCase().includes(q)
      );
    }),
  );

  const startEditPersonal = (c: PersonalContact) => {
    setEditingRow({
      category: 'personal',
      id: c.id,
      name: c.name,
      businessName: '',
      relationship: c.relationship,
      importantDate: c.importantDate,
      importantDateLabel: c.importantDateLabel,
      notes: c.memories,
      phone: c.phone,
      email: c.email,
      socialOrChannels: c.socialMedia,
    });
  };

  const startEditBusiness = (c: BusinessContact) => {
    setEditingRow({
      category: 'business',
      id: c.id,
      name: c.name,
      businessName: c.businessName,
      relationship: c.relationship,
      importantDate: c.importantDate,
      importantDateLabel: c.importantDateLabel,
      notes: c.businessNotes,
      phone: c.phone,
      email: c.email,
      socialOrChannels: c.channels,
    });
  };

  const saveInlineEdit = async () => {
    if (!editingRow) return;
    setSavingRow(true);
    try {
      if (editingRow.category === 'personal') {
        const orig = personalContacts.find((c) => c.id === editingRow.id);
        if (orig) {
          await onUpdatePersonal({
            ...orig,
            name: editingRow.name,
            relationship: editingRow.relationship,
            importantDate: editingRow.importantDate,
            importantDateLabel: editingRow.importantDateLabel,
            memories: editingRow.notes,
            phone: editingRow.phone,
            email: editingRow.email,
            socialMedia: editingRow.socialOrChannels,
          });
        }
      } else {
        const orig = businessContacts.find((c) => c.id === editingRow.id);
        if (orig) {
          await onUpdateBusiness({
            ...orig,
            name: editingRow.name,
            businessName: editingRow.businessName,
            relationship: editingRow.relationship,
            importantDate: editingRow.importantDate,
            importantDateLabel: editingRow.importantDateLabel,
            businessNotes: editingRow.notes,
            phone: editingRow.phone,
            email: editingRow.email,
            channels: editingRow.socialOrChannels,
          });
        }
      }
      setEditingRow(null);
    } finally {
      setSavingRow(false);
    }
  };

  const renderSortButton = (label: string, key: SortKey) => (
    <button
      type="button"
      onClick={() => toggleSort(key)}
      className="inline-flex items-center gap-1 font-semibold text-slate-700 hover:text-slate-900 cursor-pointer"
    >
      <span>{label}</span>
      <ArrowUpDown className="w-3 h-3 text-slate-400" />
    </button>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">
            People &amp; Contacts Database
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Spreadsheet-style databases keeping Personal friends &amp; family strictly separate
            from Business customers &amp; clients. Click any cell or Edit to modify inline, or
            click a name to open the full profile.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.vcf,text/csv,text/vcard"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (!file || !onImportContacts) return;
              setImporting(true);
              setImportFeedback(null);
              try {
                const text = await file.text();
                const parsed: Array<{
                  name: string;
                  relationship: string;
                  importantDate: string;
                  importantDateLabel?: string;
                  email?: string;
                  phone?: string;
                  notes?: string;
                  businessName?: string;
                }> = [];

                if (file.name.toLowerCase().endsWith('.vcf') || text.includes('BEGIN:VCARD')) {
                  const cards = text.split(/BEGIN:VCARD/i).slice(1);
                  for (const card of cards) {
                    const fnMatch = card.match(/^FN(?:;[^:]*)?:(.+)$/im);
                    const telMatch = card.match(/^TEL(?:;[^:]*)?:(.+)$/im);
                    const emailMatch = card.match(/^EMAIL(?:;[^:]*)?:(.+)$/im);
                    const bdayMatch = card.match(/^BDAY(?:;[^:]*)?:(\d{4}-)?(\d{2})-?(\d{2})/im);
                    const orgMatch = card.match(/^ORG(?:;[^:]*)?:(.+)$/im);
                    const name = fnMatch?.[1]?.trim() || '';
                    if (!name) continue;
                    const mmdd = bdayMatch ? `${bdayMatch[2]}-${bdayMatch[3]}` : '01-01';
                    parsed.push({
                      name,
                      relationship: orgMatch ? 'Client' : 'Friend',
                      importantDate: mmdd,
                      importantDateLabel: bdayMatch ? 'Birthday' : 'Special Day',
                      email: emailMatch?.[1]?.trim() || '',
                      phone: telMatch?.[1]?.trim() || '',
                      businessName: orgMatch?.[1]?.replace(/;/g, ' ').trim() || '',
                    });
                  }
                } else {
                  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
                  const header = (lines[0] || '').toLowerCase().split(',').map((h) => h.trim().replace(/^"|"$/g, ''));
                  const hasHeader = header.includes('name') || header.includes('email') || header.includes('phone');
                  const dataLines = hasHeader ? lines.slice(1) : lines;
                  for (const line of dataLines) {
                    const cols = line.split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
                    const get = (key: string, fallbackIdx: number) => {
                      const idx = header.indexOf(key);
                      return (idx >= 0 ? cols[idx] : cols[fallbackIdx]) || '';
                    };
                    const name = get('name', 0);
                    if (!name) continue;
                    const rawDate = get('date', 2) || get('birthday', 2) || '01-01';
                    const mmddMatch = rawDate.match(/(\d{2}-\d{2})$/);
                    parsed.push({
                      name,
                      relationship: get('relationship', 1) || 'Friend',
                      importantDate: mmddMatch ? mmddMatch[1] : '01-01',
                      email: get('email', 3),
                      phone: get('phone', 4),
                      notes: get('notes', 5),
                    });
                  }
                }

                if (parsed.length === 0) {
                  setImportFeedback('No valid contacts found in file.');
                } else {
                  const targetCat: ContactCategory =
                    tableScope === 'business' || categoryMode === 'business'
                      ? 'business'
                      : 'personal';
                  const count = await onImportContacts(targetCat, parsed);
                  setImportFeedback(`Imported ${count} contact${count === 1 ? '' : 's'} into ${targetCat}.`);
                }
              } catch (err) {
                setImportFeedback(err instanceof Error ? err.message : 'Import failed.');
              } finally {
                setImporting(false);
              }
            }}
          />
          {isNativeMobile && onImportContacts && (
            <button
              type="button"
              disabled={importing}
              onClick={() => {
                setImporting(true);
                (
                  window as unknown as { ReactNativeWebView?: { postMessage: (msg: string) => void } }
                ).ReactNativeWebView?.postMessage(JSON.stringify({ type: 'IMPORT_PHONE_CONTACTS' }));
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-teal-800 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <Smartphone className="w-3.5 h-3.5 text-teal-700" />
              <span>{importing ? 'Importing...' : 'Import Phone Contacts'}</span>
            </button>
          )}
          {onImportContacts && (
            <button
              type="button"
              disabled={importing}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5 text-teal-700" />
              <span>{importing ? 'Importing...' : 'Import CSV / .vcf'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              const rows = [
                ['Category', 'Name', 'Relationship', 'Date (MM-DD)', 'Email', 'Phone', 'Notes'],
                ...personalContacts.map((c) => [
                  'personal',
                  c.name,
                  c.relationship,
                  c.importantDate,
                  c.email,
                  c.phone,
                  c.memories,
                ]),
                ...businessContacts.map((c) => [
                  'business',
                  c.name,
                  c.relationship,
                  c.importantDate,
                  c.email,
                  c.phone,
                  c.businessNotes,
                ]),
              ];
              const csv = rows
                .map((r) =>
                  r
                    .map((v) => {
                      const s = String(v ?? '');
                      return s.includes(',') || s.includes('"') || s.includes('\n')
                        ? `"${s.replace(/"/g, '""')}"`
                        : s;
                    })
                    .join(','),
                )
                .join('\n');
              const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = 'keepup-contacts.csv';
              a.click();
              URL.revokeObjectURL(url);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-teal-700" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('agent')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-teal-700" />
            <span>Add / Edit via AI Agent</span>
          </button>
          {(categoryMode === 'personal' || categoryMode === 'both' || categoryMode === 'unset') && (
            <button
              type="button"
              onClick={() => onOpenAddContact('personal')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Personal Row</span>
            </button>
          )}
          {(categoryMode === 'business' || categoryMode === 'both' || categoryMode === 'unset') && (
            <button
              type="button"
              onClick={() => onOpenAddContact('business')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 rounded-lg hover:bg-slate-800 whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Business Row</span>
            </button>
          )}
        </div>
      </div>

      {importFeedback && (
        <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-xs text-teal-800 flex items-center justify-between gap-2">
          <span>{importFeedback}</span>
          <button
            type="button"
            onClick={() => setImportFeedback(null)}
            className="text-teal-700 hover:text-teal-900 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Filter / Search Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-3.5">
        <div className="flex flex-wrap items-center gap-3">
          {(categoryMode === 'both' || categoryMode === 'unset') && (
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => setTableScope('both')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  tableScope === 'both' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                Both Tables
              </button>
              <button
                type="button"
                onClick={() => setTableScope('personal')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  tableScope === 'personal'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                Personal Only ({personalContacts.length})
              </button>
              <button
                type="button"
                onClick={() => setTableScope('business')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                  tableScope === 'business'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600'
                }`}
              >
                Business Only ({businessContacts.length})
              </button>
            </div>
          )}

          <select
            value={relationshipFilter}
            onChange={(e) => setRelationshipFilter(e.target.value)}
            className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg text-slate-700"
          >
            <option value="all">All Relationships</option>
            {allRelationships.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>

        <div className="relative w-full lg:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search names, dates, memories, phone, email..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-teal-700"
          />
        </div>
      </div>

      {/* A. PERSONAL CONTACTS TABLE */}
      {showPersonalTable && (
        <section className="bg-white border border-slate-300 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 bg-slate-100 border-b border-slate-300 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Heart className="w-4 h-4 text-teal-700" />
              <h2 className="font-display text-sm font-bold text-slate-900">
                A. Personal Contacts Table
              </h2>
              <span className="text-xs text-slate-500 tabular-nums">
                · {filteredPersonal.length} {filteredPersonal.length === 1 ? 'row' : 'rows'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onOpenAddContact('personal')}
              className="text-xs font-semibold text-teal-700 hover:text-teal-800 cursor-pointer"
            >
              + Add Row
            </button>
          </div>

          {/* Mobile Native-Style Contact Cards */}
          <div className="md:hidden divide-y divide-slate-200 dark:divide-slate-800">
            {filteredPersonal.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                {search || relationshipFilter !== 'all'
                  ? 'No personal contacts match the current filter.'
                  : 'No personal contacts yet. Tap "+ Add Row" or tell the AI Agent.'}
              </div>
            ) : (
              filteredPersonal.map((c) => (
                <div
                  key={c.id}
                  onClick={() => onSelectContact('personal', c.id)}
                  className="p-4 flex items-start justify-between gap-3 active:bg-slate-50 dark:active:bg-slate-800/50 cursor-pointer"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-teal-50 dark:bg-teal-950 text-teal-700 dark:text-teal-300 font-display font-bold text-sm flex items-center justify-center shrink-0">
                      {c.name.slice(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">{c.name}</p>
                      <p className="text-xs text-teal-700 dark:text-teal-400 font-medium">
                        {c.relationship} · {c.importantDateLabel} ({formatMonthDayFull(c.importantDate)})
                      </p>
                      {c.memories && (
                        <p className="mt-1 text-xs text-slate-500 line-clamp-1">{c.memories}</p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void onDeleteContact('personal', c.id);
                    }}
                    aria-label={`Delete ${c.name}`}
                    className="p-2 text-slate-400 hover:text-red-600 shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-300 text-xs text-slate-700">
                  <th className="py-2.5 px-3.5 border-r border-slate-200 w-44">
                    {renderSortButton('Name', 'name')}
                  </th>
                  <th className="py-2.5 px-3.5 border-r border-slate-200 w-36">
                    {renderSortButton('Relationship', 'relationship')}
                  </th>
                  <th className="py-2.5 px-3.5 border-r border-slate-200 w-44">
                    {renderSortButton('Birthday / Special Dates', 'date')}
                  </th>
                  <th className="py-2.5 px-3.5 border-r border-slate-200 min-w-[240px]">
                    Personal Memories &amp; What Makes Them Special
                  </th>
                  <th className="py-2.5 px-3.5 border-r border-slate-200 min-w-[220px]">
                    Contact Details
                  </th>
                  <th className="py-2.5 px-3 text-right w-28 font-semibold">Row Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filteredPersonal.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 px-4 text-center text-slate-500">
                      {search || relationshipFilter !== 'all'
                        ? 'No personal rows match the current filter.'
                        : 'Personal Contacts Table is empty. Click "+ Add Row" or tell the AI Agent about a friend or family member.'}
                    </td>
                  </tr>
                ) : (
                  filteredPersonal.map((c) => {
                    const isEditing =
                      editingRow?.category === 'personal' && editingRow.id === c.id;

                    if (isEditing && editingRow) {
                      return (
                        <tr key={c.id} className="bg-teal-50/40 align-top">
                          <td className="p-2 border-r border-slate-200">
                            <input
                              type="text"
                              value={editingRow.name}
                              onChange={(e) =>
                                setEditingRow({ ...editingRow, name: e.target.value })
                              }
                              className="w-full px-2 py-1.5 text-xs bg-white border border-teal-700 rounded"
                            />
                          </td>
                          <td className="p-2 border-r border-slate-200">
                            <input
                              type="text"
                              value={editingRow.relationship}
                              onChange={(e) =>
                                setEditingRow({ ...editingRow, relationship: e.target.value })
                              }
                              className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded"
                            />
                          </td>
                          <td className="p-2 border-r border-slate-200 space-y-1">
                            <input
                              type="text"
                              value={editingRow.importantDateLabel}
                              onChange={(e) =>
                                setEditingRow({
                                  ...editingRow,
                                  importantDateLabel: e.target.value,
                                })
                              }
                              placeholder="Birthday"
                              className="w-full px-2 py-1 text-xs bg-white border border-slate-300 rounded"
                            />
                            <input
                              type="text"
                              value={editingRow.importantDate}
                              onChange={(e) =>
                                setEditingRow({ ...editingRow, importantDate: e.target.value })
                              }
                              placeholder="MM-DD (e.g. 12-15)"
                              className="w-full px-2 py-1 text-xs font-mono bg-white border border-slate-300 rounded"
                            />
                          </td>
                          <td className="p-2 border-r border-slate-200">
                            <textarea
                              rows={2}
                              value={editingRow.notes}
                              onChange={(e) =>
                                setEditingRow({ ...editingRow, notes: e.target.value })
                              }
                              className="w-full px-2 py-1 text-xs bg-white border border-slate-300 rounded"
                            />
                          </td>
                          <td className="p-2 border-r border-slate-200 space-y-1">
                            <input
                              type="text"
                              value={editingRow.phone}
                              onChange={(e) =>
                                setEditingRow({ ...editingRow, phone: e.target.value })
                              }
                              placeholder="Phone"
                              className="w-full px-2 py-1 text-xs bg-white border border-slate-300 rounded"
                            />
                            <input
                              type="text"
                              value={editingRow.email}
                              onChange={(e) =>
                                setEditingRow({ ...editingRow, email: e.target.value })
                              }
                              placeholder="Email"
                              className="w-full px-2 py-1 text-xs bg-white border border-slate-300 rounded"
                            />
                            <input
                              type="text"
                              value={editingRow.socialOrChannels}
                              onChange={(e) =>
                                setEditingRow({
                                  ...editingRow,
                                  socialOrChannels: e.target.value,
                                })
                              }
                              placeholder="Social media (FB, IG...)"
                              className="w-full px-2 py-1 text-xs bg-white border border-slate-300 rounded"
                            />
                          </td>
                          <td className="p-2 text-right space-x-1 whitespace-nowrap">
                            <button
                              type="button"
                              disabled={savingRow}
                              onClick={saveInlineEdit}
                              title="Save row"
                              className="p-1.5 bg-teal-700 text-white rounded hover:bg-teal-800 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingRow(null)}
                              title="Cancel"
                              className="p-1.5 bg-white border border-slate-300 text-slate-600 rounded hover:bg-slate-100 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    }

                    return (
                      <tr key={c.id} className="hover:bg-slate-50/80 transition-colors">
                        <td
                          onClick={() => onSelectContact('personal', c.id)}
                          className="py-2.5 px-3.5 border-r border-slate-200 font-semibold text-teal-800 hover:underline cursor-pointer"
                        >
                          {c.name}
                        </td>
                        <td
                          onClick={() => startEditPersonal(c)}
                          title="Click to edit cell"
                          className="py-2.5 px-3.5 border-r border-slate-200 text-slate-700 cursor-pointer hover:bg-slate-100/60"
                        >
                          {c.relationship}
                        </td>
                        <td
                          onClick={() => startEditPersonal(c)}
                          title="Click to edit cell"
                          className="py-2.5 px-3.5 border-r border-slate-200 text-slate-800 tabular-nums cursor-pointer hover:bg-slate-100/60"
                        >
                          <span className="font-medium">{formatMonthDayFull(c.importantDate)}</span>
                          <span className="text-slate-500 ml-1">({c.importantDateLabel})</span>
                        </td>
                        <td
                          onClick={() => startEditPersonal(c)}
                          title="Click to edit cell"
                          className="py-2.5 px-3.5 border-r border-slate-200 text-slate-700 leading-relaxed cursor-pointer hover:bg-slate-100/60"
                        >
                          {c.memories || <span className="text-slate-400">Click to add memories</span>}
                        </td>
                        <td
                          onClick={() => startEditPersonal(c)}
                          title="Click to edit contact details"
                          className="py-2.5 px-3.5 border-r border-slate-200 text-slate-600 cursor-pointer hover:bg-slate-100/60"
                        >
                          <div className="space-y-0.5">
                            {c.phone && <div>Phone: {c.phone}</div>}
                            {c.email && <div>Email: {c.email}</div>}
                            {c.socialMedia && <div>Social: {c.socialMedia}</div>}
                            {!c.phone && !c.email && !c.socialMedia && (
                              <span className="text-slate-400">Click to add Phone, Email, Social</span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-1">
                          <button
                            type="button"
                            onClick={() => onSelectContact('personal', c.id)}
                            title="Open Profile"
                            className="p-1.5 text-slate-600 hover:text-teal-700 rounded hover:bg-slate-100 cursor-pointer"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => startEditPersonal(c)}
                            title="Edit Row"
                            className="p-1.5 text-slate-600 hover:text-slate-900 rounded hover:bg-slate-100 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteContact('personal', c.id)}
                            title="Delete Row"
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded hover:bg-slate-100 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* B. BUSINESS CONTACTS TABLE */}
      {showBusinessTable && (
        <section className="bg-white border border-slate-300 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 bg-slate-100 border-b border-slate-300 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <Briefcase className="w-4 h-4 text-slate-900" />
              <h2 className="font-display text-sm font-bold text-slate-900">
                B. Business Contacts Table
              </h2>
              <span className="text-xs text-slate-500 tabular-nums">
                · {filteredBusiness.length} {filteredBusiness.length === 1 ? 'row' : 'rows'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => onOpenAddContact('business')}
              className="text-xs font-semibold text-slate-900 hover:text-teal-700 cursor-pointer"
            >
              + Add Row
            </button>
          </div>

          {/* Mobile Native-Style Business Cards */}
          <div className="md:hidden divide-y divide-slate-200 dark:divide-slate-800">
            {filteredBusiness.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                {search || relationshipFilter !== 'all'
                  ? 'No business contacts match the current filter.'
                  : 'No business contacts yet. Tap "+ Add Row" or tell the AI Agent.'}
              </div>
            ) : (
              filteredBusiness.map((c) => (
                <div
                  key={c.id}
                  onClick={() => onSelectContact('business', c.id)}
                  className="p-4 flex items-start justify-between gap-3 active:bg-slate-50 dark:active:bg-slate-800/50 cursor-pointer"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-display font-bold text-sm flex items-center justify-center shrink-0">
                      {c.name.slice(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">
                        {c.name}
                        {c.businessName ? ` · ${c.businessName}` : ''}
                      </p>
                      <p className="text-xs text-teal-700 dark:text-teal-400 font-medium">
                        {c.relationship} · {c.importantDateLabel} ({formatMonthDayFull(c.importantDate)})
                      </p>
                      {c.businessNotes && (
                        <p className="mt-1 text-xs text-slate-500 line-clamp-1">{c.businessNotes}</p>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void onDeleteContact('business', c.id);
                    }}
                    aria-label={`Delete ${c.name}`}
                    className="p-2 text-slate-400 hover:text-red-600 shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-300 text-xs text-slate-700">
                  <th className="py-2.5 px-3.5 border-r border-slate-200 w-52">
                    {renderSortButton('Name / Business Name', 'name')}
                  </th>
                  <th className="py-2.5 px-3.5 border-r border-slate-200 w-36">
                    {renderSortButton('Relationship', 'relationship')}
                  </th>
                  <th className="py-2.5 px-3.5 border-r border-slate-200 w-44">
                    {renderSortButton('Birthday / Business Special Dates', 'date')}
                  </th>
                  <th className="py-2.5 px-3.5 border-r border-slate-200 min-w-[240px]">
                    Business Notes / Customer Memories
                  </th>
                  <th className="py-2.5 px-3.5 border-r border-slate-200 min-w-[220px]">
                    Contact Details
                  </th>
                  <th className="py-2.5 px-3 text-right w-28 font-semibold">Row Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filteredBusiness.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 px-4 text-center text-slate-500">
                      {search || relationshipFilter !== 'all'
                        ? 'No business rows match the current filter.'
                        : 'Business Contacts Table is empty. Click "+ Add Row" or tell the AI Agent about a client or customer.'}
                    </td>
                  </tr>
                ) : (
                  filteredBusiness.map((c) => {
                    const isEditing =
                      editingRow?.category === 'business' && editingRow.id === c.id;

                    if (isEditing && editingRow) {
                      return (
                        <tr key={c.id} className="bg-teal-50/40 align-top">
                          <td className="p-2 border-r border-slate-200 space-y-1">
                            <input
                              type="text"
                              value={editingRow.name}
                              onChange={(e) =>
                                setEditingRow({ ...editingRow, name: e.target.value })
                              }
                              placeholder="Contact Name"
                              className="w-full px-2 py-1 text-xs bg-white border border-teal-700 rounded"
                            />
                            <input
                              type="text"
                              value={editingRow.businessName}
                              onChange={(e) =>
                                setEditingRow({ ...editingRow, businessName: e.target.value })
                              }
                              placeholder="Business Name"
                              className="w-full px-2 py-1 text-xs bg-white border border-slate-300 rounded"
                            />
                          </td>
                          <td className="p-2 border-r border-slate-200">
                            <input
                              type="text"
                              value={editingRow.relationship}
                              onChange={(e) =>
                                setEditingRow({ ...editingRow, relationship: e.target.value })
                              }
                              className="w-full px-2 py-1.5 text-xs bg-white border border-slate-300 rounded"
                            />
                          </td>
                          <td className="p-2 border-r border-slate-200 space-y-1">
                            <input
                              type="text"
                              value={editingRow.importantDateLabel}
                              onChange={(e) =>
                                setEditingRow({
                                  ...editingRow,
                                  importantDateLabel: e.target.value,
                                })
                              }
                              placeholder="Birthday / Milestone"
                              className="w-full px-2 py-1 text-xs bg-white border border-slate-300 rounded"
                            />
                            <input
                              type="text"
                              value={editingRow.importantDate}
                              onChange={(e) =>
                                setEditingRow({ ...editingRow, importantDate: e.target.value })
                              }
                              placeholder="MM-DD"
                              className="w-full px-2 py-1 text-xs font-mono bg-white border border-slate-300 rounded"
                            />
                          </td>
                          <td className="p-2 border-r border-slate-200">
                            <textarea
                              rows={2}
                              value={editingRow.notes}
                              onChange={(e) =>
                                setEditingRow({ ...editingRow, notes: e.target.value })
                              }
                              className="w-full px-2 py-1 text-xs bg-white border border-slate-300 rounded"
                            />
                          </td>
                          <td className="p-2 border-r border-slate-200 space-y-1">
                            <input
                              type="text"
                              value={editingRow.phone}
                              onChange={(e) =>
                                setEditingRow({ ...editingRow, phone: e.target.value })
                              }
                              placeholder="Phone"
                              className="w-full px-2 py-1 text-xs bg-white border border-slate-300 rounded"
                            />
                            <input
                              type="text"
                              value={editingRow.email}
                              onChange={(e) =>
                                setEditingRow({ ...editingRow, email: e.target.value })
                              }
                              placeholder="Email"
                              className="w-full px-2 py-1 text-xs bg-white border border-slate-300 rounded"
                            />
                            <input
                              type="text"
                              value={editingRow.socialOrChannels}
                              onChange={(e) =>
                                setEditingRow({
                                  ...editingRow,
                                  socialOrChannels: e.target.value,
                                })
                              }
                              placeholder="Channels (WhatsApp, LinkedIn...)"
                              className="w-full px-2 py-1 text-xs bg-white border border-slate-300 rounded"
                            />
                          </td>
                          <td className="p-2 text-right space-x-1 whitespace-nowrap">
                            <button
                              type="button"
                              disabled={savingRow}
                              onClick={saveInlineEdit}
                              title="Save row"
                              className="p-1.5 bg-teal-700 text-white rounded hover:bg-teal-800 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingRow(null)}
                              title="Cancel"
                              className="p-1.5 bg-white border border-slate-300 text-slate-600 rounded hover:bg-slate-100 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    }

                    return (
                      <tr key={c.id} className="hover:bg-slate-50/80 transition-colors">
                        <td
                          onClick={() => onSelectContact('business', c.id)}
                          className="py-2.5 px-3.5 border-r border-slate-200 cursor-pointer"
                        >
                          <div className="font-semibold text-teal-800 hover:underline">{c.name}</div>
                          {c.businessName && (
                            <div className="text-slate-500 mt-0.5">{c.businessName}</div>
                          )}
                        </td>
                        <td
                          onClick={() => startEditBusiness(c)}
                          title="Click to edit cell"
                          className="py-2.5 px-3.5 border-r border-slate-200 text-slate-700 cursor-pointer hover:bg-slate-100/60"
                        >
                          {c.relationship}
                        </td>
                        <td
                          onClick={() => startEditBusiness(c)}
                          title="Click to edit cell"
                          className="py-2.5 px-3.5 border-r border-slate-200 text-slate-800 tabular-nums cursor-pointer hover:bg-slate-100/60"
                        >
                          <span className="font-medium">{formatMonthDayFull(c.importantDate)}</span>
                          <span className="text-slate-500 ml-1">({c.importantDateLabel})</span>
                        </td>
                        <td
                          onClick={() => startEditBusiness(c)}
                          title="Click to edit cell"
                          className="py-2.5 px-3.5 border-r border-slate-200 text-slate-700 leading-relaxed cursor-pointer hover:bg-slate-100/60"
                        >
                          {c.businessNotes || (
                            <span className="text-slate-400">Click to add business notes</span>
                          )}
                        </td>
                        <td
                          onClick={() => startEditBusiness(c)}
                          title="Click to edit contact details"
                          className="py-2.5 px-3.5 border-r border-slate-200 text-slate-600 cursor-pointer hover:bg-slate-100/60"
                        >
                          <div className="space-y-0.5">
                            {c.phone && <div>Phone: {c.phone}</div>}
                            {c.email && <div>Email: {c.email}</div>}
                            {c.channels && <div>Channels: {c.channels}</div>}
                            {!c.phone && !c.email && !c.channels && (
                              <span className="text-slate-400">
                                Click to add Phone, Email, Channels
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-1">
                          <button
                            type="button"
                            onClick={() => onSelectContact('business', c.id)}
                            title="Open Profile"
                            className="p-1.5 text-slate-600 hover:text-teal-700 rounded hover:bg-slate-100 cursor-pointer"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => startEditBusiness(c)}
                            title="Edit Row"
                            className="p-1.5 text-slate-600 hover:text-slate-900 rounded hover:bg-slate-100 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void onDeleteContact('business', c.id)}
                            title="Delete Row"
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded hover:bg-slate-100 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
