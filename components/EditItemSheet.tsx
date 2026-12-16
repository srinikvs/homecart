import { useState } from 'react';

import { ErrorText } from '@/components/ErrorText';
import { QuantityFields } from '@/components/QuantityFields';
import { Button } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import { TextField } from '@/components/ui/TextField';
import { useHousehold } from '@/contexts/HouseholdContext';
import { useNetwork } from '@/contexts/NetworkContext';
import { parseQuantity } from '@/lib/itemMerge';
import { messageOf, updateItem } from '@/lib/items';
import { OFFLINE_MESSAGE } from '@/lib/messages';
import type { ListItem } from '@/lib/types';

type Props = {
  item: ListItem;
  onClose: () => void;
  onSaved: (item: ListItem) => void;
  /** Refreshes the list, which may have moved on since the sheet opened. */
  onFailed: () => void;
};

/** Edit name, quantity, unit and category. The row changes only after the server accepts. */
export function EditItemSheet({ item, onClose, onSaved, onFailed }: Props) {
  const { categories } = useHousehold();
  const { offline, reportError } = useNetwork();
  const [name, setName] = useState(item.name);
  const [values, setValues] = useState({ quantity: String(item.quantity), unit: item.unit, categoryId: item.category_id });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    const trimmed = name.trim();
    const quantity = parseQuantity(values.quantity);
    if (!trimmed || quantity === null) return setError(trimmed ? 'Enter a quantity greater than 0' : 'Enter a product name');
    if (offline) return setError(OFFLINE_MESSAGE);
    const unit = values.unit.trim();
    setBusy(true);
    setError(null);
    try {
      await updateItem(item.id, { name: trimmed, quantity, unit, categoryId: values.categoryId }, Number(item.quantity));
      onSaved({ ...item, name: trimmed, quantity, qty: String(quantity), unit, category_id: values.categoryId });
      onClose();
    } catch (e) {
      onFailed();
      reportError(e);
      setError(messageOf(e, 'Could not save the item'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet visible title="Edit item" onClose={onClose}>
      <TextField label="Product name" value={name} onChangeText={setName} />
      <QuantityFields categories={categories} values={values} onChange={(patch) => setValues((v) => ({ ...v, ...patch }))} />
      {error ? <ErrorText>{error}</ErrorText> : null}
      <Button label="Save" busy={busy} disabled={offline} onPress={() => void save()} />
    </Sheet>
  );
}
