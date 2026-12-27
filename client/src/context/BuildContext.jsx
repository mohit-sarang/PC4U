/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useState, useEffect, useCallback } from 'react';

const BUILD_KEY = 'pc4u_build';
const SAVED_ID_KEY = 'pc4u_active_saved_id';
const BUILD_NAME_KEY = 'pc4u_active_build_name';

const BuildContext = createContext(null);

function readStoredBuild() {
  try {
    const raw = localStorage.getItem(BUILD_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function BuildProvider({ children }) {
  const [build, setBuildRaw] = useState(() => readStoredBuild());
  const [activeSavedBuildId, setActiveSavedBuildIdRaw] = useState(
    () => localStorage.getItem(SAVED_ID_KEY) || null
  );
  const [activeBuildName, setActiveBuildNameRaw] = useState(
    () => localStorage.getItem(BUILD_NAME_KEY) || ''
  );

  const setActiveSavedBuildId = useCallback((id) => {
    setActiveSavedBuildIdRaw(id);
    try {
      if (id) {
        localStorage.setItem(SAVED_ID_KEY, String(id));
      } else {
        localStorage.removeItem(SAVED_ID_KEY);
      }
    } catch {
      // Ignore localStorage errors
    }
  }, []);

  const setActiveBuildName = useCallback((name) => {
    setActiveBuildNameRaw(name);
    try {
      if (name) {
        localStorage.setItem(BUILD_NAME_KEY, name);
      } else {
        localStorage.removeItem(BUILD_NAME_KEY);
      }
    } catch {
      // Ignore localStorage errors
    }
  }, []);

  const setBuild = useCallback(
    (updater) => {
      setBuildRaw((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        try {
          localStorage.setItem(BUILD_KEY, JSON.stringify(next || {}));
        } catch {
          // Ignore localStorage errors
        }
        return next || {};
      });
      setActiveSavedBuildId(null);
    },
    [setActiveSavedBuildId]
  );

  const loadSavedBuild = useCallback(
    (savedBuild) => {
      const components = savedBuild?.components || {};
      const id = savedBuild?._id || savedBuild?.id || null;
      const name = savedBuild?.name || '';

      setBuildRaw(components);
      setActiveSavedBuildId(id ? String(id) : null);
      setActiveBuildName(name);

      try {
        localStorage.setItem(BUILD_KEY, JSON.stringify(components));
        localStorage.setItem(
          'pc4u_cart',
          JSON.stringify(Object.values(components).filter(Boolean))
        );
      } catch {
        // Ignore localStorage errors
      }
    },
    [setActiveSavedBuildId, setActiveBuildName]
  );

  const clearBuild = useCallback(() => {
    setBuildRaw({});
    setActiveSavedBuildId(null);
    setActiveBuildName('');
    try {
      localStorage.removeItem(BUILD_KEY);
      localStorage.removeItem('pc4u_cart');
    } catch {
      // Ignore localStorage errors
    }
  }, [setActiveSavedBuildId, setActiveBuildName]);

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
          const res = await fetch(`http://localhost:5000/api/hardware/${slotId}`);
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
        try {
          localStorage.setItem(BUILD_KEY, JSON.stringify(next));
        } catch {
          // Ignore localStorage errors
        }
        return next;
      });
    });

    return () => {
      isMounted = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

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
