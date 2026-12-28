import { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import {
  maskLettersOnlyInput,
  validateFullName,
  validateEmail,
  validatePassword,
} from '../utils/validation.js';
import './LoginPage.css';

const FAN_BLADE_ANGLES = ['0.00', '51.43', '102.86', '154.29', '205.71', '257.14', '308.57'];
const POST_CHECK_ORDER = ['PSU', 'MOTHERBOARD', 'CPU', 'RAM', 'SSD', 'GPU', 'LIQUID COOLING'];

function FanBlades() {
  return (
    <g transform="scale(.3)">
      {FAN_BLADE_ANGLES.map((deg) => (
        <path
          key={deg}
          d="M4-18C14-30 16-46 8-56C22-55 34-44 32-34C24-28 18-20 15-10Z"
          transform={`rotate(${deg})`}
        />
      ))}
    </g>
  );
}

export default function LoginPage({ initialMode = 'login' }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, register, continueAsGuest } = useAuth();
  const currentYear = new Date().getFullYear();

  const [mode, setMode] = useState(initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Interactive Rig State
  const [rigOutput, setRigOutput] = useState('CLICK PARTS OR FANS');
  const [isExploded, setIsExploded] = useState(false);
  const [fansOn, setFansOn] = useState({
    REAR: true,
    'FRONT 01': true,
    'FRONT 02': true,
    'FRONT 03': true,
  });
  const [optAdded, setOptAdded] = useState({
    'LIQUID COOLING': false,
    GPU: false,
  });
  const [litParts, setLitParts] = useState({});

  const leftRef = useRef(null);
  const rigRef = useRef(null);
  const fanRotRefs = useRef({});
  const fanStateRef = useRef({
    REAR: { a: 0, v: 0 },
    'FRONT 01': { a: 0, v: 0 },
    'FRONT 02': { a: 0, v: 0 },
    'FRONT 03': { a: 0, v: 0 },
  });
  const fansOnRef = useRef(fansOn);
  const isExplodedRef = useRef(isExploded);

  useEffect(() => {
    fansOnRef.current = fansOn;
  }, [fansOn]);

  useEffect(() => {
    isExplodedRef.current = isExploded;
  }, [isExploded]);

  const boostRef = useRef(0);
  const hotFanRef = useRef(null);
  const mouseRef = useRef({ x: 0, y: 0 });
  const seqTimersRef = useRef([]);

  const rawFrom = location.state?.from;
  const fromPath =
    typeof rawFrom === 'string'
      ? rawFrom
      : rawFrom?.pathname
        ? `${rawFrom.pathname}${rawFrom.search || ''}`
        : '/';
  const redirectNotice = location.state?.message || '';

  const applyRigTransforms = useCallback(() => {
    const svg = rigRef.current;
    if (!svg) return;
    const ex = isExplodedRef.current;
    const { x: mx, y: my } = mouseRef.current;
    const groups = svg.querySelectorAll(':scope > g');
    groups.forEach((g) => {
      const gx = Number(g.dataset.x || 0);
      const gy = Number(g.dataset.y || 0);
      const gd = Number(g.dataset.d || 0);
      g.style.transform = `translate(${(ex ? gx : 0) + mx * gd * 2}px,${(ex ? gy : 0) + my * gd * 2}px)`;
    });
  }, []);

  useEffect(() => {
    applyRigTransforms();
  }, [isExploded, applyRigTransforms]);

  // Fan rotation loop
  useEffect(() => {
    let last = performance.now();
    let rafId = 0;

    const tick = (t) => {
      const dt = Math.min((t - last) / 1000, 0.05);
      last = t;
      boostRef.current *= Math.exp(-dt * 1.5);

      Object.keys(fanStateRef.current).forEach((key) => {
        const st = fanStateRef.current[key];
        const isOn = fansOnRef.current[key];
        const goal = isOn
          ? 140 + boostRef.current + (hotFanRef.current === key ? 220 : 0)
          : 0;
        st.v += (goal - st.v) * Math.min(dt * 3, 1);
        st.a = (st.a + st.v * dt) % 360;
        const el = fanRotRefs.current[key];
        if (el) {
          el.setAttribute('transform', `rotate(${st.a})`);
        }
      });

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      seqTimersRef.current.forEach(clearTimeout);
    };
  }, []);

  const resetPostLit = useCallback(() => {
    seqTimersRef.current.forEach(clearTimeout);
    seqTimersRef.current = [];
    setLitParts({});
  }, []);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setError('');
    setFieldErrors({});
    navigate(nextMode === 'login' ? '/login' : '/register', {
      state: location.state,
      replace: true,
    });
  };

  const handleToggleFan = (fanName) => {
    setFansOn((prev) => {
      const next = !prev[fanName];
      setRigOutput(`${fanName} — ${next ? '50%' : 'OFF'}`);
      return { ...prev, [fanName]: next };
    });
  };

  const handlePartAction = (partName, isOpt) => {
    resetPostLit();
    if (isOpt) {
      setOptAdded((prev) => {
        const next = !prev[partName];
        setRigOutput(`${partName} — ${next ? 'ADDED' : 'CLICK TO ADD'}`);
        return { ...prev, [partName]: next };
      });
    } else {
      setRigOutput(`${partName} — CORE PART`);
    }
  };

  const handlePartHover = (partName, isOpt) => {
    if (isOpt) {
      setRigOutput(`${partName} — ${optAdded[partName] ? 'ADDED' : 'CLICK TO ADD'}`);
    } else {
      setRigOutput(`${partName} — CORE PART`);
    }
  };

  const runPostCheckAnimation = () => {
    resetPostLit();
    const activeOrder = POST_CHECK_ORDER.filter(
      (n) => n !== 'GPU' && n !== 'LIQUID COOLING' ? true : optAdded[n]
    );
    activeOrder.forEach((partName, i) => {
      const timer = setTimeout(() => {
        setLitParts((prev) => ({ ...prev, [partName]: true }));
        setRigOutput(
          i === activeOrder.length - 1
            ? `POST OK — ${activeOrder.length} PARTS`
            : `CHECKING ${partName}`
        );
      }, i * 160);
      seqTimersRef.current.push(timer);
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    boostRef.current = 600;
    runPostCheckAnimation();

    const nextErrors = {};
    if (mode === 'register') {
      const nameErr = validateFullName(name);
      if (nameErr) nextErrors.fullName = nameErr;
    }
    const emailErr = validateEmail(email);
    if (emailErr) nextErrors.email = emailErr;

    const passErr = validatePassword(password);
    if (passErr) nextErrors.password = passErr;

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setIsSubmitting(true);

    try {
      if (mode === 'login') {
        await login(email.trim(), password);
      } else {
        await register(name.trim().toUpperCase(), email.trim(), password);
      }
      if (location.state?.pendingPreBuilt) {
        navigate('/checkout', {
          replace: true,
          state: { applyPreBuilt: location.state.pendingPreBuilt },
        });
      } else {
        navigate(fromPath, { replace: true });
      }
    } catch (err) {
      if (err.fieldErrors) {
        setFieldErrors(err.fieldErrors);
      } else {
        setError(err.message || 'Authentication failed.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleContinueAsGuest = () => {
    continueAsGuest();
    navigate('/', { replace: true, state: null });
  };

  const partClass = (partName, isOpt = false) =>
    `part${isOpt ? ' opt' : ''}${isOpt && !optAdded[partName] ? ' empty' : ''}${litParts[partName] ? ' on' : ''}`;

  return (
    <div className="pc4u-login-page">
      <div className="wrap">
        <main className="box">
          <section
            className="left"
            ref={leftRef}
            onPointerMove={(e) => {
              if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || e.pointerType !== 'mouse') return;
              const r = leftRef.current?.getBoundingClientRect();
              if (!r) return;
              mouseRef.current = {
                x: (e.clientX - r.left) / r.width - 0.5,
                y: (e.clientY - r.top) / r.height - 0.5,
              };
              applyRigTransforms();
            }}
            onPointerLeave={() => {
              mouseRef.current = { x: 0, y: 0 };
              applyRigTransforms();
            }}
          >
            <div className="brand">
              <div className="logo">PC4U.</div>
              <div className="sub">Custom PC Builder</div>
            </div>

            <div className="mid">
              <svg
                id="rig"
                ref={rigRef}
                viewBox="-130 -142 200 252"
                width="163"
                height="205"
                aria-label="Interactive PC tower with four fans"
              >
                <g data-d="2" data-x="0" data-y="0">
                  <path
                    className="d"
                    pathLength="1"
                    style={{ animationDelay: '0.1s' }}
                    d="M-95.3,55.0 L0.0,0.0 L43.3,25.0M0.0,0.0 L0.0,-130.0"
                  />
                  <path
                    className="d k"
                    pathLength="1"
                    style={{ animationDelay: '0.0s' }}
                    d="M43.3,25.0 L-52.0,80.0 L-52.0,-50.0 L43.3,-105.0 ZM0.0,-130.0 L43.3,-105.0 L-52.0,-50.0 L-95.3,-75.0 ZM-52.0,80.0 L-95.3,55.0 L-95.3,-75.0"
                  />
                </g>

                <g data-d="3" data-x="0" data-y="0">
                  <g
                    className={partClass('MOTHERBOARD')}
                    tabIndex={0}
                    role="button"
                    aria-label="MOTHERBOARD"
                    onClick={() => handlePartAction('MOTHERBOARD', false)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handlePartAction('MOTHERBOARD', false);
                      }
                    }}
                    onPointerEnter={() => handlePartHover('MOTHERBOARD', false)}
                    onFocus={() => handlePartHover('MOTHERBOARD', false)}
                  >
                    <path d="M-3.5,-28.0 L-76.2,14.0 L-76.2,-70.0 L-3.5,-112.0 Z" />
                  </g>
                </g>

                <g data-d="3" data-x="10" data-y="6">
                  <g
                    className={partClass('SSD')}
                    tabIndex={0}
                    role="button"
                    aria-label="SSD"
                    onClick={() => handlePartAction('SSD', false)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handlePartAction('SSD', false);
                      }
                    }}
                    onPointerEnter={() => handlePartHover('SSD', false)}
                    onFocus={() => handlePartHover('SSD', false)}
                  >
                    <path d="M-6.1,-26.5 L-28.6,-13.5 L-28.6,-20.5 L-6.1,-33.5 Z" />
                    <path d="M-8.7,-35.0 L-6.1,-33.5 L-28.6,-20.5 L-31.2,-22.0 Z" />
                    <path d="M-31.2,-15.0 L-28.6,-13.5 L-28.6,-20.5 L-31.2,-22.0 Z" />
                  </g>
                </g>

                <g data-d="3" data-x="16" data-y="9">
                  <g
                    className={partClass('CPU')}
                    tabIndex={0}
                    role="button"
                    aria-label="CPU"
                    onClick={() => handlePartAction('CPU', false)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handlePartAction('CPU', false);
                      }
                    }}
                    onPointerEnter={() => handlePartHover('CPU', false)}
                    onFocus={() => handlePartHover('CPU', false)}
                  >
                    <path d="M-20.8,-56.0 L-41.6,-44.0 L-41.6,-68.0 L-20.8,-80.0 Z" />
                    <path d="M-26.0,-83.0 L-20.8,-80.0 L-41.6,-68.0 L-46.8,-71.0 Z" />
                    <path d="M-46.8,-47.0 L-41.6,-44.0 L-41.6,-68.0 L-46.8,-71.0 Z" />
                    <path d="M-26.0,-59.0 L-36.4,-53.0 L-36.4,-65.0 L-26.0,-71.0 Z" />
                  </g>
                </g>

                <g data-d="3" data-x="26" data-y="15">
                  <g
                    className={partClass('RAM')}
                    tabIndex={0}
                    role="button"
                    aria-label="RAM"
                    onClick={() => handlePartAction('RAM', false)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handlePartAction('RAM', false);
                      }
                    }}
                    onPointerEnter={() => handlePartHover('RAM', false)}
                    onFocus={() => handlePartHover('RAM', false)}
                  >
                    <path d="M-43.3,-31.0 L-45.9,-29.5 L-45.9,-69.5 L-43.3,-71.0 Z" />
                    <path d="M-52.0,-76.0 L-43.3,-71.0 L-45.9,-69.5 L-54.6,-74.5 Z" />
                    <path d="M-54.6,-34.5 L-45.9,-29.5 L-45.9,-69.5 L-54.6,-74.5 Z" />
                    <path d="M-50.2,-27.0 L-52.8,-25.5 L-52.8,-65.5 L-50.2,-67.0 Z" />
                    <path d="M-58.9,-72.0 L-50.2,-67.0 L-52.8,-65.5 L-61.5,-70.5 Z" />
                    <path d="M-61.5,-30.5 L-52.8,-25.5 L-52.8,-65.5 L-61.5,-70.5 Z" />
                  </g>
                </g>

                <g data-d="4" data-x="0" data-y="-26">
                  <g
                    className={partClass('LIQUID COOLING', true)}
                    tabIndex={0}
                    role="button"
                    aria-label="LIQUID COOLING"
                    onClick={() => handlePartAction('LIQUID COOLING', true)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handlePartAction('LIQUID COOLING', true);
                      }
                    }}
                    onPointerEnter={() => handlePartHover('LIQUID COOLING', true)}
                    onFocus={() => handlePartHover('LIQUID COOLING', true)}
                  >
                    <path d="M20.8,-91.0 L-46.8,-52.0 L-46.8,-60.0 L20.8,-99.0 Z" />
                    <path d="M-3.5,-113.0 L20.8,-99.0 L-46.8,-60.0 L-71.0,-74.0 Z" />
                    <path d="M-71.0,-66.0 L-46.8,-52.0 L-46.8,-60.0 L-71.0,-74.0 Z" />
                    <path className="pipe" d="M-28.6,-69.5 L-18.2,-63.5 L-18.2,-82.5" />
                    <path className="pipe" d="M-35.5,-59.5 L-34.6,-48.0 L-34.6,-73.0" />
                  </g>
                </g>

                <g data-d="4" data-x="34" data-y="20">
                  <g
                    className={partClass('GPU', true)}
                    tabIndex={0}
                    role="button"
                    aria-label="GPU"
                    onClick={() => handlePartAction('GPU', true)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handlePartAction('GPU', true);
                      }
                    }}
                    onPointerEnter={() => handlePartHover('GPU', true)}
                    onFocus={() => handlePartHover('GPU', true)}
                  >
                    <path d="M15.6,-29.0 L-57.2,13.0 L-57.2,1.0 L15.6,-41.0 Z" />
                    <path d="M-5.2,-53.0 L15.6,-41.0 L-57.2,1.0 L-77.9,-11.0 Z" />
                    <path d="M-77.9,1.0 L-57.2,13.0 L-57.2,1.0 L-77.9,-11.0 Z" />
                    <path className="vent" d="M6.9,-26.0 L6.9,-34.0" />
                    <path className="vent" d="M0.0,-22.0 L0.0,-30.0" />
                    <path className="vent" d="M-6.9,-18.0 L-6.9,-26.0" />
                    <path className="vent" d="M-13.9,-14.0 L-13.9,-22.0" />
                    <path className="vent" d="M-20.8,-10.0 L-20.8,-18.0" />
                    <path className="vent" d="M-27.7,-6.0 L-27.7,-14.0" />
                    <path className="vent" d="M-34.6,-2.0 L-34.6,-10.0" />
                    <path className="vent" d="M-41.6,2.0 L-41.6,-6.0" />
                    <path className="vent" d="M-48.5,6.0 L-48.5,-2.0" />
                  </g>
                </g>

                <g data-d="3" data-x="8" data-y="22">
                  <g
                    className={partClass('PSU')}
                    tabIndex={0}
                    role="button"
                    aria-label="PSU"
                    onClick={() => handlePartAction('PSU', false)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handlePartAction('PSU', false);
                      }
                    }}
                    onPointerEnter={() => handlePartHover('PSU', false)}
                    onFocus={() => handlePartHover('PSU', false)}
                  >
                    <path d="M33.8,20.5 L-9.5,45.5 L-9.5,20.5 L33.8,-4.5 Z" />
                    <path d="M-0.9,-24.5 L33.8,-4.5 L-9.5,20.5 L-44.2,0.5 Z" />
                    <path d="M-44.2,25.5 L-9.5,45.5 L-9.5,20.5 L-44.2,0.5 Z" />
                    <path d="M26.8,19.5 L-2.6,36.5 L-2.6,21.5 L26.8,4.5 Z" />
                  </g>
                </g>

                {/* REAR FAN */}
                <g data-d="3" data-x="-14" data-y="-8">
                  <g transform="matrix(.866 .5 0 1 16.5 -88.5)">
                    <g
                      className={`f${fansOn.REAR ? '' : ' off'}`}
                      tabIndex={0}
                      role="button"
                      aria-pressed={fansOn.REAR}
                      aria-label="REAR fan"
                      onClick={() => handleToggleFan('REAR')}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleToggleFan('REAR');
                        }
                      }}
                      onPointerEnter={() => {
                        hotFanRef.current = 'REAR';
                        setRigOutput(`REAR — ${fansOn.REAR ? '50%' : 'OFF'}`);
                      }}
                      onPointerLeave={() => {
                        hotFanRef.current = null;
                      }}
                      onFocus={() => {
                        hotFanRef.current = 'REAR';
                        setRigOutput(`REAR — ${fansOn.REAR ? '50%' : 'OFF'}`);
                      }}
                      onBlur={() => {
                        hotFanRef.current = null;
                      }}
                    >
                      <circle className="ring" r="19" />
                      <g
                        className="rot"
                        ref={(el) => {
                          fanRotRefs.current.REAR = el;
                        }}
                      >
                        <FanBlades />
                      </g>
                      <circle className="hub" r="5" />
                    </g>
                  </g>
                </g>

                {/* FRONT 01-03 FANS */}
                <g data-d="4" data-x="-28" data-y="16">
                  {[
                    { name: 'FRONT 01', y: '-38.5' },
                    { name: 'FRONT 02', y: '2.5' },
                    { name: 'FRONT 03', y: '43.5' },
                  ].map((fan) => (
                    <g key={fan.name} transform={`matrix(.866 .5 0 1 -73.6 ${fan.y})`}>
                      <g
                        className={`f${fansOn[fan.name] ? '' : ' off'}`}
                        tabIndex={0}
                        role="button"
                        aria-pressed={fansOn[fan.name]}
                        aria-label={`${fan.name} fan`}
                        onClick={() => handleToggleFan(fan.name)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleToggleFan(fan.name);
                          }
                        }}
                        onPointerEnter={() => {
                          hotFanRef.current = fan.name;
                          setRigOutput(`${fan.name} — ${fansOn[fan.name] ? '50%' : 'OFF'}`);
                        }}
                        onPointerLeave={() => {
                          hotFanRef.current = null;
                        }}
                        onFocus={() => {
                          hotFanRef.current = fan.name;
                          setRigOutput(`${fan.name} — ${fansOn[fan.name] ? '50%' : 'OFF'}`);
                        }}
                        onBlur={() => {
                          hotFanRef.current = null;
                        }}
                      >
                        <circle className="ring" r="19" />
                        <g
                          className="rot"
                          ref={(el) => {
                            fanRotRefs.current[fan.name] = el;
                          }}
                        >
                          <FanBlades />
                        </g>
                        <circle className="hub" r="5" />
                      </g>
                    </g>
                  ))}
                </g>
              </svg>

              <div className="out" aria-live="polite">
                {rigOutput}
              </div>

              <div className="bar">
                <button
                  type="button"
                  aria-pressed={isExploded}
                  onClick={() => setIsExploded((prev) => !prev)}
                >
                  EXPLODE
                </button>
              </div>
            </div>

            <div className="copy">© {currentYear} PC4U. — All rights reserved.</div>
          </section>

          <form
            className={mode === 'register' ? 'create' : ''}
            noValidate
            onSubmit={handleSubmit}
          >
            <div className="tabs">
              <button
                type="button"
                aria-pressed={mode === 'login'}
                onClick={() => switchMode('login')}
              >
                Sign in
              </button>
              <button
                type="button"
                aria-pressed={mode === 'register'}
                onClick={() => switchMode('register')}
              >
                Create account
              </button>
            </div>

            {redirectNotice && <p className="notice-msg">▲ {redirectNotice}</p>}

            <label className="fld nm">
              <span>Full name</span>
              <input
                name="name"
                type="text"
                maxLength={60}
                autoComplete="name"
                placeholder="Your full name"
                value={name}
                onChange={(e) => {
                  const input = e.target;
                  const cursor = input.selectionStart;
                  const raw = input.value;
                  const { value, warning } = maskLettersOnlyInput(raw);
                  const nextVal = value.toUpperCase();
                  const nextCursor = Math.max(0, (cursor ?? 0) - (raw.length - nextVal.length));
                  setName(nextVal);
                  setFieldErrors((prev) => ({ ...prev, fullName: warning }));
                  resetPostLit();
                  boostRef.current = Math.min(boostRef.current + 40, 160);
                  requestAnimationFrame(() => {
                    if (document.activeElement === input) {
                      input.setSelectionRange(nextCursor, nextCursor);
                    }
                  });
                }}
                onBlur={() => {
                  if (mode !== 'register') return;
                  const err = validateFullName(name);
                  if (err) setFieldErrors((prev) => ({ ...prev, fullName: err }));
                }}
                className={fieldErrors.fullName ? 'err' : ''}
              />
              {fieldErrors.fullName && <p className="err-msg">▲ {fieldErrors.fullName}</p>}
            </label>

            <label className="fld">
              <span>Email address</span>
              <input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="name@domain.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: '' }));
                  resetPostLit();
                  boostRef.current = Math.min(boostRef.current + 40, 160);
                }}
                onBlur={() => {
                  if (!email.trim()) return;
                  const err = validateEmail(email);
                  if (err) setFieldErrors((prev) => ({ ...prev, email: err }));
                }}
                className={fieldErrors.email ? 'err' : ''}
              />
              {fieldErrors.email && <p className="err-msg">▲ {fieldErrors.email}</p>}
            </label>

            <div className="pw">
              <label className="fld">
                <span>Password</span>
                <input
                  id="pass"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  placeholder="Enter password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: '' }));
                    resetPostLit();
                    boostRef.current = Math.min(boostRef.current + 40, 160);
                  }}
                  onBlur={() => {
                    if (!password) return;
                    const err = validatePassword(password);
                    if (err) setFieldErrors((prev) => ({ ...prev, password: err }));
                  }}
                  className={fieldErrors.password ? 'err' : ''}
                />
                {fieldErrors.password && <p className="err-msg">▲ {fieldErrors.password}</p>}
              </label>
              <button
                type="button"
                className="see-btn"
                aria-pressed={showPassword}
                onClick={() => setShowPassword((prev) => !prev)}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>

            {error && <p className="notice-msg">▲ {error}</p>}

            <button className="cta" type="submit" disabled={isSubmitting}>
              {isSubmitting
                ? 'PLEASE WAIT...'
                : mode === 'register'
                  ? 'CREATE ACCOUNT'
                  : 'SIGN IN'}
            </button>

            <button
              type="button"
              className="skip"
              onClick={handleContinueAsGuest}
            >
              Continue without signing in
            </button>
          </form>
        </main>
      </div>
    </div>
  );
}
