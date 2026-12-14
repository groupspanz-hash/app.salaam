import React, { useEffect, useState, useCallback } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  writeBatch,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
} from 'firebase/firestore';
import { db, auth } from './firebase';
import { handleFirestoreError, OperationType } from './firebaseErrors';
import { useAuthState } from 'react-firebase-hooks/auth';
import { AdminAccount } from '../types';

export type AccountType = 'owner' | 'admin' | 'disabled_admin' | null;

export interface StoreContextState {
  user: ReturnType<typeof useAuthState>[0];
  loadingAuth: boolean;
  resolvingAccess: boolean;
  storeOwnerUid: string | null;
  accountType: AccountType;
  adminProfile: AdminAccount | null;
}

/**
 * Resolves whether the currently authenticated Google user is a Store Owner
 * or an authorized Admin linked to an Owner's store via /adminAccess/{email}.
 */
export function useStoreContext(): StoreContextState {
  const [user, loadingAuth] = useAuthState(auth);
  const [resolvingAccess, setResolvingAccess] = useState(true);
  const [accountType, setAccountType] = useState<AccountType>(null);
  const [storeOwnerUid, setStoreOwnerUid] = useState<string | null>(null);
  const [adminProfile, setAdminProfile] = useState<AdminAccount | null>(null);

  useEffect(() => {
    if (loadingAuth) {
      setResolvingAccess(true);
      return;
    }

    if (!user || !user.email) {
      setAccountType(null);
      setStoreOwnerUid(null);
      setAdminProfile(null);
      setResolvingAccess(false);
      return;
    }

    const normalizedEmail = user.email.trim().toLowerCase();
    const path = `adminAccess/${normalizedEmail}`;
    setResolvingAccess(true);

    const unsubscribe = onSnapshot(
      doc(db, 'adminAccess', normalizedEmail),
      (docSnap) => {
        if (docSnap.exists()) {
          const data = { ...(docSnap.data() as Omit<AdminAccount, 'id'>), id: docSnap.id };
          setAdminProfile(data);
          if (data.status === 'active') {
            setAccountType('admin');
            setStoreOwnerUid(data.ownerUid);
          } else {
            setAccountType('disabled_admin');
            setStoreOwnerUid(null);
          }
        } else {
          setAdminProfile(null);
          setAccountType('owner');
          setStoreOwnerUid(user.uid);
        }
        setResolvingAccess(false);
      },
      (error) => {
        setResolvingAccess(false);
        handleFirestoreError(error, OperationType.GET, path);
      }
    );

    return () => unsubscribe();
  }, [user?.uid, user?.email, loadingAuth]);

  return {
    user,
    loadingAuth,
    resolvingAccess,
    storeOwnerUid,
    accountType,
    adminProfile,
  };
}

/**
 * Real-time collection hook scoped to the active storeOwnerUid workspace
 * so both Store Owner and Authorized Admins share the same live store data.
 */
export function useFirestoreCollection<T extends { id: string }>(
  collectionName: string,
  initialData: T[] = [],
  storeOwnerUid: string | null = null
): [T[], (value: React.SetStateAction<T[]>) => void, boolean] {
  const [data, setData] = useState<T[]>(initialData);
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    if (!storeOwnerUid) {
      setData(initialData);
      setInitialized(false);
      return;
    }

    setInitialized(false);
    const path = `users/${storeOwnerUid}/${collectionName}`;
    const q = collection(db, path);
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items = snapshot.docs.map((docSnap) => ({
          ...docSnap.data(),
          id: docSnap.id,
        })) as T[];
        setData(items);
        setInitialized(true);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );

    return () => unsubscribe();
  }, [storeOwnerUid, collectionName]);

  const setFirestoreData = async (action: React.SetStateAction<T[]>) => {
    if (!storeOwnerUid) {
      setData(action);
      return;
    }

    const newData = typeof action === 'function' ? (action as any)(data) : action;
    const oldData = data;

    // Optimistic update
    setData(newData);

    try {
      const batch = writeBatch(db);

      const newItemsMap = new Map((newData as T[]).map((item) => [item.id, item]));
      const oldItemsMap = new Map((oldData as T[]).map((item) => [item.id, item]));

      // Add & Update
      for (const [id, item] of newItemsMap.entries()) {
        const path = `users/${storeOwnerUid}/${collectionName}`;
        const ref = doc(db, path, id as string);

        const cleanItem: Record<string, any> = {};
        Object.entries(item as Record<string, any>).forEach(([key, val]) => {
          if (key !== 'id' && val !== undefined) {
            cleanItem[key] = val;
          }
        });

        const dataToWrite = { ...cleanItem, userId: storeOwnerUid };

        const oldItem = oldItemsMap.get(id);
        if (!oldItem || JSON.stringify(oldItem) !== JSON.stringify(item)) {
          batch.set(ref, dataToWrite, { merge: true });
        }
      }

      // Delete
      for (const id of oldItemsMap.keys()) {
        if (!newItemsMap.has(id)) {
          const path = `users/${storeOwnerUid}/${collectionName}`;
          batch.delete(doc(db, path, id as string));
        }
      }

      await batch.commit();
    } catch (err) {
      // Rollback on failure
      setData(oldData);
      handleFirestoreError(err, OperationType.WRITE, `users/${storeOwnerUid}/${collectionName}`);
    }
  };

  return [data, setFirestoreData, initialized];
}

/**
 * Real-time document hook (e.g. storeSettings/balances) scoped to storeOwnerUid.
 */
export function useFirestoreDocument<T extends object>(
  pathSuffix: string,
  initialData: T,
  storeOwnerUid: string | null = null
): [T, (value: React.SetStateAction<T>) => void, boolean] {
  const [data, setData] = useState<T>(initialData);
  const [initialized, setInitialized] = useState(false);

  useEffect(() => {
    if (!storeOwnerUid) {
      setData(initialData);
      setInitialized(false);
      return;
    }

    setInitialized(false);
    const path = `users/${storeOwnerUid}/${pathSuffix}`;
    const unsubscribe = onSnapshot(
      doc(db, path),
      (docSnap) => {
        if (docSnap.exists()) {
          setData(docSnap.data() as T);
        } else {
          setData(initialData);
        }
        setInitialized(true);
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, path);
      }
    );

    return () => unsubscribe();
  }, [storeOwnerUid, pathSuffix]);

  const setFirestoreData = async (action: React.SetStateAction<T>) => {
    if (!storeOwnerUid) {
      setData(action);
      return;
    }

    const newData = typeof action === 'function' ? (action as any)(data) : action;
    const oldData = data;
    setData(newData);

    try {
      const path = `users/${storeOwnerUid}/${pathSuffix}`;
      const ref = doc(db, path);
      const cleanData: Record<string, any> = {};
      Object.entries(newData as Record<string, any>).forEach(([key, val]) => {
        if (key !== 'id' && val !== undefined) {
          cleanData[key] = val;
        }
      });
      const dataToWrite = { ...cleanData, userId: storeOwnerUid };
      await setDoc(ref, dataToWrite, { merge: true });
    } catch (err) {
      setData(oldData);
      handleFirestoreError(err, OperationType.WRITE, `users/${storeOwnerUid}/${pathSuffix}`);
    }
  };

  return [data, setFirestoreData, initialized];
}

/**
 * Hook for Store Owners to manage authorized Admin accounts under /adminAccess.
 */
export function useOwnerAdmins(ownerUid: string | null, ownerEmail: string | null, enabled: boolean) {
  const [admins, setAdmins] = useState<AdminAccount[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!enabled || !ownerUid) {
      setAdmins([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const q = query(collection(db, 'adminAccess'), where('ownerUid', '==', ownerUid));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const items = snapshot.docs
          .map((docSnap) => ({
            ...(docSnap.data() as Omit<AdminAccount, 'id'>),
            id: docSnap.id,
          }))
          .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        setAdmins(items);
        setLoading(false);
      },
      (error) => {
        setLoading(false);
        handleFirestoreError(error, OperationType.LIST, 'adminAccess');
      }
    );

    return () => unsubscribe();
  }, [ownerUid, enabled]);

  const addAdmin = useCallback(
    async (input: { name: string; email: string; note?: string }) => {
      if (!ownerUid || !ownerEmail) {
        throw new Error('Sesi Owner tidak valid.');
      }

      const normalizedEmail = input.email.trim().toLowerCase();
      const trimmedName = input.name.trim().slice(0, 100);
      const trimmedNote = (input.note || '').trim().slice(0, 200);
      const normalizedOwnerEmail = ownerEmail.trim().toLowerCase();

      const emailRegex = /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/;
      if (!emailRegex.test(normalizedEmail) || normalizedEmail.length > 254) {
        throw new Error('Format alamat email tidak valid.');
      }
      if (!trimmedName) {
        throw new Error('Nama admin wajib diisi.');
      }
      if (normalizedEmail === normalizedOwnerEmail) {
        throw new Error('Email Owner tidak dapat didaftarkan sebagai akun Admin.');
      }
      if (admins.some((a) => a.email === normalizedEmail)) {
        throw new Error('Email ini sudah terdaftar sebagai admin di toko Anda.');
      }

      const payload: Omit<AdminAccount, 'id'> = {
        email: normalizedEmail,
        name: trimmedName,
        ownerUid,
        ownerEmail: normalizedOwnerEmail,
        role: 'admin',
        status: 'active',
        note: trimmedNote,
        createdAt: new Date().toISOString(),
      };

      const path = `adminAccess/${normalizedEmail}`;
      try {
        await setDoc(doc(db, 'adminAccess', normalizedEmail), payload);
      } catch (err: any) {
        if (err?.code === 'permission-denied') {
          throw new Error('Email ini sudah terdaftar sebagai admin di toko lain atau izin ditolak.');
        }
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    [ownerUid, ownerEmail, admins]
  );

  const updateAdmin = useCallback(
    async (emailId: string, updates: { name?: string; status?: 'active' | 'inactive'; note?: string }) => {
      const normalizedEmail = emailId.trim().toLowerCase();
      const path = `adminAccess/${normalizedEmail}`;
      const payload: Record<string, string> = {};
      if (updates.name !== undefined) payload.name = updates.name.trim().slice(0, 100);
      if (updates.status !== undefined) payload.status = updates.status;
      if (updates.note !== undefined) payload.note = updates.note.trim().slice(0, 200);

      try {
        await updateDoc(doc(db, 'adminAccess', normalizedEmail), payload);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, path);
      }
    },
    []
  );

  const deleteAdmin = useCallback(async (emailId: string) => {
    const normalizedEmail = emailId.trim().toLowerCase();
    const path = `adminAccess/${normalizedEmail}`;
    try {
      await deleteDoc(doc(db, 'adminAccess', normalizedEmail));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }, []);

  return { admins, loading, addAdmin, updateAdmin, deleteAdmin };
}
