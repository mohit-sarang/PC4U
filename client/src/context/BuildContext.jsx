import { API_URL } from '../utils/api.js';
/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { useAuth, clearAllBuildStorage } from './AuthContext.jsx';

const GUEST_BUILD_KEY = 'pc4u_build_guest';

const BuildContext = createContext(null);

const SLOT_ALIAS_MAP = {
  cpu: ['cpu', 'processor', 'CPU', 'Processor'],
  mobo: ['mobo', 'motherboard', 'Mobo', 'Motherboard'],
  ram: ['ram', 'memory', 'RAM', 'Memory'],
  storage: ['storage', 'ssd', 'Storage'],
  gpu: ['gpu', 'graphics', 'graphicsCard', 'videoCard', 'GPU', 'Graphics Card'],
  psu: ['psu', 'powerSupply', 'power_supply', 'PSU', 'Power Supply'],
  case: ['case', 'cabinet', 'chassis', 'Case'],
  cooler: ['cooler', 'cooling', 'cpuCooler', 'Cooler', 'Cooling'],
};

export function normalizeBuildComponents(rawComponents) {
  if (!rawComponents) return {};

  const normalized = {};

  if (Array.isArray(rawComponents)) {
    for (const item of rawComponents) {
      if (!item || typeof item !== 'object') continue;
      const cat = String(item.category || item.slot || item.type || '').trim();
      for (const [canonicalKey, aliases] of Object.entries(SLOT_ALIAS_MAP)) {
        if (aliases.some((a) => a.toLowerCase() === cat.toLowerCase())) {
          normalized[canonicalKey] = item;
          break;
        }
      }
    }
    return normalized;
  }

  if (typeof rawComponents === 'object') {
    for (const [canonicalKey, aliases] of Object.entries(SLOT_ALIAS_MAP)) {
      for (const alias of aliases) {
        if (rawComponents[alias]) {
          normalized[canonicalKey] = rawComponents[alias];
          break;
        }
      }
    }
  }

  return normalized;
}

function getSessionKey(userId, isGuest) {
  if (userId) return `pc4u_build_user_${userId}`;
  if (isGuest) return GUEST_BUILD_KEY;
  return null;
}

function readSessionBuild(key) {
  if (!key) return { components: {}, activeSavedBuildId: null, activeBuildName: '' };
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return { components: {}, activeSavedBuildId: null, activeBuildName: '' };
    const parsed = JSON.parse(raw);
    return {
      components: normalizeBuildComponents(parsed?.components),
      activeSavedBuildId: parsed?.activeSavedBuildId || null,
      activeBuildName: parsed?.activeBuildName || '',
    };
  } catch {
    return { components: {}, activeSavedBuildId: null, activeBuildName: '' };
  }
}

function writeSessionBuild(key, state) {
  if (!key) return;
  try {
    sessionStorage.setItem(
      key,
      JSON.stringify({
        components: state.components || {},
        activeSavedBuildId: state.activeSavedBuildId || null,
        activeBuildName: state.activeBuildName || '',
      })
    );
  } catch {
    // Ignore sessionStorage errors
  }
}

function clearLegacyGlobalKeys() {
  const legacyKeys = [
    'pc4u_build',
    'pc4u_cart',
    'pc4u_active_saved_id',
    'pc4u_active_build_name',
    'selectedComponents',
    'activeBuildName',
    'activeSavedBuildId',
  ];
  for (const k of legacyKeys) {
    try {
      localStorage.removeItem(k);
    } catch {
      // Ignore
    }
  }
}

export function BuildProvider({ children }) {
  const { user, isGuest, authLoading } = useAuth();
  const currentUserId = user?._id || user?.id ? String(user._id || user.id) : null;
  const activeKey = getSessionKey(currentUserId, isGuest);

  const [build, setBuildRaw] = useState(() => readSessionBuild(activeKey).components);
  const [activeSavedBuildId, setActiveSavedBuildIdRaw] = useState(
    () => readSessionBuild(activeKey).activeSavedBuildId
  );
  const [activeBuildName, setActiveBuildNameRaw] = useState(
    () => readSessionBuild(activeKey).activeBuildName
  );

  const prevSessionRef = useRef({ userId: null, isGuest: false, initialized: false });
  const latestStateRef = useRef({ build, activeSavedBuildId, activeBuildName });

  useEffect(() => {
    latestStateRef.current = { build, activeSavedBuildId, activeBuildName };
  }, [build, activeSavedBuildId, activeBuildName]);

  useEffect(() => {
    if (authLoading) return;

    const prev = prevSessionRef.current;

    if (!prev.initialized) {
      clearLegacyGlobalKeys();
      const loaded = readSessionBuild(activeKey);
      setBuildRaw(loaded.components);
      setActiveSavedBuildIdRaw(loaded.activeSavedBuildId);
      setActiveBuildNameRaw(loaded.activeBuildName);
      prevSessionRef.current = { userId: currentUserId, isGuest, initialized: true };
      return;
    }

    // Sign out: authenticated -> unauthenticated, or guest -> unauthenticated
    if (!currentUserId && !isGuest && (prev.userId || prev.isGuest)) {
      setBuildRaw({});
      setActiveSavedBuildIdRaw(null);
      setActiveBuildNameRaw('');
      clearAllBuildStorage();
      prevSessionRef.current = { userId: null, isGuest: false, initialized: true };
      return;
    }

    // Guest -> Authenticated User
    if (!prev.userId && prev.isGuest && currentUserId) {
      const guestState = latestStateRef.current;
      const filledCount = Object.values(guestState.build || {}).filter(Boolean).length;
      try {
        sessionStorage.removeItem(GUEST_BUILD_KEY);
      } catch {
        // Ignore
      }

      if (filledCount > 0) {
        const carried = {
          components: guestState.build,
          activeSavedBuildId: null,
          activeBuildName: guestState.activeBuildName || '',
        };
        writeSessionBuild(`pc4u_build_user_${currentUserId}`, carried);
        setBuildRaw(carried.components);
        setActiveSavedBuildIdRaw(null);
        setActiveBuildNameRaw(carried.activeBuildName);
      } else {
        setBuildRaw({});
        setActiveSavedBuildIdRaw(null);
        setActiveBuildNameRaw('');
      }
      prevSessionRef.current = { userId: currentUserId, isGuest: false, initialized: true };
      return;
    }

    // Fresh sign in or account switch
    if (prev.userId !== currentUserId) {
      if (prev.userId) {
        try {
          sessionStorage.removeItem(`pc4u_build_user_${prev.userId}`);
        } catch {
          // Ignore
        }
      }
      const loaded = readSessionBuild(activeKey);
      setBuildRaw(loaded.components);
      setActiveSavedBuildIdRaw(loaded.activeSavedBuildId);
      setActiveBuildNameRaw(loaded.activeBuildName);
      prevSessionRef.current = { userId: currentUserId, isGuest, initialized: true };
      return;
    }

    // Entering guest mode from unauthenticated
    if (!prev.isGuest && isGuest && !currentUserId) {
      const loaded = readSessionBuild(GUEST_BUILD_KEY);
      setBuildRaw(loaded.components);
      setActiveSavedBuildIdRaw(loaded.activeSavedBuildId);
      setActiveBuildNameRaw(loaded.activeBuildName);
      prevSessionRef.current = { userId: null, isGuest: true, initialized: true };
    }
  }, [authLoading, currentUserId, isGuest, activeKey]);

  const setActiveSavedBuildId = useCallback(
    (id) => {
      const nextId = id ? String(id) : null;
      setActiveSavedBuildIdRaw(nextId);
      writeSessionBuild(activeKey, {
        components: latestStateRef.current.build,
        activeSavedBuildId: nextId,
        activeBuildName: latestStateRef.current.activeBuildName,
      });
    },
    [activeKey]
  );

  const setActiveBuildName = useCallback(
    (name) => {
      const nextName = name || '';
      setActiveBuildNameRaw(nextName);
      writeSessionBuild(activeKey, {
        components: latestStateRef.current.build,
        activeSavedBuildId: latestStateRef.current.activeSavedBuildId,
        activeBuildName: nextName,
      });
    },
    [activeKey]
  );

  const setBuild = useCallback(
    (updater) => {
      setBuildRaw((prev) => {
        const next = (typeof updater === 'function' ? updater(prev) : updater) || {};
        writeSessionBuild(activeKey, {
          components: next,
          activeSavedBuildId: null,
          activeBuildName: latestStateRef.current.activeBuildName,
        });
        return next;
      });
      setActiveSavedBuildIdRaw(null);
    },
    [activeKey]
  );

  const loadSavedBuild = useCallback(
    (savedBuild) => {
      const components = normalizeBuildComponents(savedBuild?.components);
      const id = savedBuild?._id || savedBuild?.id ? String(savedBuild._id || savedBuild.id) : null;
      const name = savedBuild?.name || '';

      setBuildRaw(components);
      setActiveSavedBuildIdRaw(id);
      setActiveBuildNameRaw(name);

      writeSessionBuild(activeKey, {
        components,
        activeSavedBuildId: id,
        activeBuildName: name,
      });
    },
    [activeKey]
  );

  const clearBuild = useCallback(() => {
    setBuildRaw({});
    setActiveSavedBuildIdRaw(null);
    setActiveBuildNameRaw('');
    if (activeKey) {
      try {
        sessionStorage.removeItem(activeKey);
      } catch {
        // Ignore
      }
    }
  }, [activeKey]);

  // Hydrate any saved build parts missing specs from the live catalog
  useEffect(() => {
    const entries = Object.entries(build || {}).filter(
      ([, item]) => item && (!item.specs || Object.keys(item.specs).length === 0)
    );
    if (entries.length === 0) return;

    let isMounted = true;

    Promise.all(
      entries.map(async ([slotId, item]) => {
        try {
          const res = await fetch(`${API_URL}/api/hardware/${slotId}`);
          if (!res.ok) return null;
          const catalog = await res.json();
          if (!Array.isArray(catalog)) return null;
          const match = catalog.find(
            (c) =>
              (item._id && c._id === item._id) ||
              (item.name && c.name?.toUpperCase() === item.name?.toUpperCase())
          );
          return match ? [slotId, match] : null;
        } catch {
          return null;
        }
      })
    ).then((results) => {
      if (!isMounted) return;
      const updates = results.filter(Boolean);
      if (updates.length === 0) return;

      setBuildRaw((prev) => {
        const next = { ...prev };
        for (const [slotId, freshItem] of updates) {
          next[slotId] = freshItem;
        }
        writeSessionBuild(activeKey, {
          components: next,
          activeSavedBuildId: latestStateRef.current.activeSavedBuildId,
          activeBuildName: latestStateRef.current.activeBuildName,
        });
        return next;
      });
    });

    return () => {
      isMounted = false;
    };
  }, [activeKey]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <BuildContext.Provider
      value={{
        build,
        setBuild,
        activeSavedBuildId,
        setActiveSavedBuildId,
        activeBuildName,
        setActiveBuildName,
        loadSavedBuild,
        clearBuild,
      }}
    >
      {children}
    </BuildContext.Provider>
  );
}

export function useBuild() {
  return useContext(BuildContext);
}
