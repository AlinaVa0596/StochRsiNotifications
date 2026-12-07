const BASE = '/api/diary';

export async function getDiaryEntries() {
  const res = await fetch(BASE);
  if (!res.ok) throw new Error(`Failed to load diary: ${res.status}`);
  return res.json();
}

export async function addDiaryEntry(entry) {
  const res = await fetch(BASE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(entry),
  });
  if (!res.ok) throw new Error(`Failed to save entry: ${res.status}`);
  return res.json();
}

export async function updateDiaryEntry(id, updates) {
  const res = await fetch(`${BASE}/${id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates),
  });
  if (!res.ok) throw new Error(`Failed to update entry: ${res.status}`);
  return res.json();
}

export async function deleteDiaryEntry(id) {
  const res = await fetch(`${BASE}/${id}`, { method: 'DELETE' });
  if (!res.ok) throw new Error(`Failed to delete entry: ${res.status}`);
}

export async function clearDiaryEntries() {
  const res = await fetch(BASE, { method: 'DELETE' });
  if (!res.ok) throw new Error(`Failed to clear diary: ${res.status}`);
}
