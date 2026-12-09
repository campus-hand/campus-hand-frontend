'use client';

import { useEffect } from 'react';
import { DeviceClaimStore } from '../models/device-claim';

/**
 * After someone signs up or logs in on a device that shared uploads without
 * an account, moves those uploads into the account. Renders nothing. The
 * upload code loads only when this device has a claim waiting, so other app
 * pages stay light.
 */
export function DeviceClaimSync() {
  useEffect(() => {
    const store = DeviceClaimStore.forBrowser();
    if (!store.current()) return;
    void import('../models/create-upload-source').then(({ createUploadSource }) => {
      const source = createUploadSource();
      if (source.mode === 'api') void store.moveInto(source);
    });
  }, []);
  return null;
}
