import { useState } from 'react';

import { ErrorText } from '@/components/ErrorText';
import { Button } from '@/components/ui/Button';
import { Sheet } from '@/components/ui/Sheet';
import { TextField } from '@/components/ui/TextField';
import { useNetwork } from '@/contexts/NetworkContext';
import { maskDateInput, usDateError, usToIsoDate } from '@/lib/dates';
import { messageOf } from '@/lib/items';
import { setExpiry } from '@/lib/shelfData';
import type { ListItem } from '@/lib/types';

type Props = { item: ListItem; onClose: () => void; onSaved: (item: ListItem) => void };

/** Optional question after an item is struck off. Mounted only while open. */
export function ExpirySheet({ item, onClose, onSaved }: Props) {
  const { offline, reportError } = useNetwork();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    const invalid = usDateError(value);
    if (invalid) return setError(invalid);
    const expiresOn = usToIsoDate(value) as string;
    setBusy(true);
    setError(null);
    try {
      await setExpiry(item.id, expiresOn);
      onSaved({ ...item, expires_on: expiresOn });
      onClose();
    } catch (e) {
      reportError(e);
      setError(messageOf(e, 'Could not save the date'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet visible title={`When does ${item.name} expire?`} onClose={onClose}>
      <TextField
        label="Expires on (MM/DD/YYYY)"
        keyboardType="number-pad"
        value={value}
        onChangeText={(next) => setValue((previous) => maskDateInput(next, previous))}
      />
      {error ? <ErrorText>{error}</ErrorText> : null}
      <Button label="Save date" busy={busy} disabled={offline} onPress={() => void save()} />
      <Button label="Skip" variant="text" onPress={onClose} />
    </Sheet>
  );
}
