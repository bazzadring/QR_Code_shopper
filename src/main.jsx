
import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import QRCode from "qrcode";
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { collection, onSnapshot, setDoc, doc, deleteDoc } from "firebase/firestore";
import { auth, db } from "./firebase";
import "./styles.css";
import koffiechicksOverlay from "./koffiechicks-overlay.png";

const starterCoffee = {
  id: "colombia-excelso",
  name: "Colombia Excelso EP",
  origin: "Colombia",
  farms: "Various farms",
  variety: "Bourbon, Castillo, Caturra, Colombia, Typica",
  region: "Various regions",
  process: "Washed",
  harvest: "2022/23",
  altitude: "1860m",
  mouthfeel: "Full body",
  tastingNotes: "Caramel, citrus, milk chocolate, nuts and peach",
  productUrl:
    "https://backtoblackcoffee.nl/en/shop/colombia-excelso-ep-washed/",
  active: true,
};

const emptyForm = {
  name: "",
  origin: "",
  farms: "",
  variety: "",
  region: "",
  process: "",
  harvest: "",
  altitude: "",
  mouthfeel: "",
  tastingNotes: "",
  productUrl: "",
};

const detailFields = [
  ["Farms", "farms"],
  ["Variety", "variety"],
  ["Region", "region"],
  ["Processing", "process"],
  ["Harvest", "harvest"],
  ["Altitude", "altitude"],
  ["Mouthfeel", "mouthfeel"],
];


function CoffeeCard({ coffee }) {
  const [qr, setQr] = useState("");

  useEffect(() => {
    let cancelled = false;

    QRCode.toDataURL(coffee.productUrl, {
      width: 400,
      margin: 2,
      errorCorrectionLevel: "H",
    })
      .then((url) => {
        if (!cancelled) setQr(url);
      })
      .catch(() => setQr(""));

    return () => {
      cancelled = true;
    };
  }, [coffee.productUrl]);

  const availableDetails = detailFields.filter(
    ([, key]) => coffee[key]?.trim()
  );

  return (
    <article className="coffee-card">
      <img
  src={koffiechicksOverlay}
  alt=""
  className="card-artwork"
/>
      <div className="card-copy">
        <div className="card-brand">BACK TO BLACK COFFEE</div>

        <h2>{coffee.name}</h2>

        {coffee.origin && (
          <div className="card-origin">{coffee.origin}</div>
        )}

        {coffee.tastingNotes && (
          <div className="card-tasting">
            <strong>Notes:</strong> {coffee.tastingNotes}
          </div>
        )}

        {availableDetails.length > 0 && (
          <div className="card-details">
            {availableDetails.map(([label, key]) => (
              <div className="card-detail" key={key}>
                <strong>{label}:</strong>
                <span>{coffee[key]}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card-qr-panel">
        <div className="card-qr">
          {qr ? (
            <img src={qr} alt={`QR code for ${coffee.name}`} />
          ) : (
            <span>Preparing QR code…</span>
          )}
        </div>
        <div className="card-scan">SCAN TO EXPLORE THIS COFFEE</div>
      </div>

      <div className="card-footer">backtoblackcoffee.nl</div>
    </article>
  );
}


function App() {
    const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState("");

  const [coffees, setCoffees] = useState([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [databaseError, setDatabaseError] = useState("");
  const [selected, setSelected] = useState([]);
const [copies, setCopies] = useState(1);
const [editingId, setEditingId] = useState(null);
const [showForm, setShowForm] = useState(false);
const [search, setSearch] = useState("");
const [sortOrder, setSortOrder] = useState("recent");
const [form, setForm] = useState(emptyForm);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);
    });

    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!user) {
      setCoffees([]);
      setDataLoading(true);
      return;
    }

    setDataLoading(true);

    const unsubscribe = onSnapshot(
      collection(db, "coffees"),
      (snapshot) => {
        const coffeeRecords = snapshot.docs.map((coffeeDoc) => ({
          ...emptyForm,
          ...coffeeDoc.data(),
          id: coffeeDoc.id,
        }));

        setCoffees(coffeeRecords);
        setDatabaseError("");
        setDataLoading(false);
      },
      (error) => {
        console.error("Firestore error:", error);
        setDatabaseError("Unable to load coffees. Please refresh the page.");
        setDataLoading(false);
      }
    );

    return unsubscribe;
  }, [user]);
    async function handleLogin(event) {
    event.preventDefault();
    setLoginError("");

    try {
      await signInWithEmailAndPassword(
        auth,
        loginEmail.trim(),
        loginPassword
      );
      setLoginPassword("");
    } catch (error) {
      setLoginError("Email or password not recognised. Please try again.");
    }
  }

  async function handleLogout() {
    await signOut(auth);
  }

  const sortedActiveCoffees = useMemo(() => {
    const active = coffees.filter((coffee) => coffee.active);
    return [...active].sort((a, b) => {
      if (sortOrder === "az") {
        return (a.name || "").localeCompare(b.name || "", undefined, {
          sensitivity: "base",
        });
      }
      if (sortOrder === "za") {
        return (b.name || "").localeCompare(a.name || "", undefined, {
          sensitivity: "base",
        });
      }
      if (sortOrder === "oldest") {
        return (a.createdAt || 0) - (b.createdAt || 0);
      }
      // Most recently updated first, falling back to the original date added.
      return (
        (b.updatedAt || b.createdAt || 0) -
        (a.updatedAt || a.createdAt || 0)
      );
    });
  }, [coffees, sortOrder]);

  const activeCoffees = useMemo(
    () =>
      sortedActiveCoffees.filter((coffee) =>
        `${coffee.name} ${coffee.origin}`
          .toLowerCase()
          .includes(search.toLowerCase())
      ),
    [sortedActiveCoffees, search]
  );

  function startNewCoffee() {
    setEditingId(null);
    setForm(emptyForm);
    setShowForm(true);
  }

  function startEdit(coffee) {
    setEditingId(coffee.id);
    setForm({ ...emptyForm, ...coffee });
    setShowForm(true);
  }

    async function saveCoffee(event) {
    event.preventDefault();

    const cleanUrl = form.productUrl.trim();

    try {
      const parsedUrl = new URL(cleanUrl);
      if (!["http:", "https:"].includes(parsedUrl.protocol)) {
        throw new Error("Invalid URL");
      }
    } catch {
      alert("Please enter a valid product page URL.");
      return;
    }

    if (!form.name.trim()) {
      alert("Please enter a coffee name.");
      return;
    }

    const existingCoffee = editingId
      ? coffees.find((item) => item.id === editingId)
      : null;
    const now = Date.now();

    const coffee = {
      ...form,
      productUrl: cleanUrl,
      id: editingId || crypto.randomUUID(),
      // Keep the original date. Older records without one get a date now.
      createdAt: existingCoffee?.createdAt ?? now,
      // Every save records when the coffee was last changed.
      updatedAt: now,
      active: existingCoffee?.active ?? true,
    };

    try {
      await setDoc(doc(db, "coffees", coffee.id), coffee);
      setShowForm(false);
      setForm(emptyForm);
      setEditingId(null);
    } catch (error) {
      console.error("Save error:", error);
      alert("Could not save this coffee. Please try again.");
    }
  }
    async function toggleActive(id) {
    const coffee = coffees.find((item) => item.id === id);

    if (!coffee) return;

    try {
      await setDoc(
        doc(db, "coffees", id),
        {
          ...coffee,
          active: !coffee.active,
          createdAt: coffee.createdAt ?? Date.now(),
          updatedAt: Date.now(),
        }
      );

      setSelected((current) => current.filter((item) => item !== id));
    } catch (error) {
      console.error("Update error:", error);
      alert("Could not update this coffee. Please try again.");
    }
  }

  async function deleteCoffee(coffee) {
    const confirmed = window.confirm(
      `Permanently delete "${coffee.name}"? This cannot be undone.`
    );

    if (!confirmed) return;

    try {
      await deleteDoc(doc(db, "coffees", coffee.id));
      setSelected((current) => current.filter((item) => item !== coffee.id));

      if (editingId === coffee.id) {
        setShowForm(false);
        setForm(emptyForm);
        setEditingId(null);
      }
    } catch (error) {
      console.error("Delete error:", error);
      alert("Could not delete this coffee. Please try again.");
    }
  }
  function toggleSelected(id) {
    setSelected((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id]
    );
  }

  const selectedCoffees = sortedActiveCoffees.filter((coffee) =>
    selected.includes(coffee.id)
  );

  const cardsToPrint = selectedCoffees.flatMap((coffee) =>
    Array.from({ length: copies }, (_, index) => ({
      ...coffee,
      printId: `${coffee.id}-${index}`,
    }))
  );

  const printPages = [];
  for (let i = 0; i < cardsToPrint.length; i += 8) {
    printPages.push(cardsToPrint.slice(i, i + 8));
  }

  function updateField(key, value) {
    setForm((current) => ({ ...current, [key]: value }));
  }

    if (authLoading) {
    return <div className="login-screen">Loading Coffee Cards...</div>;
  }

  if (!user) {
    return (
      <main className="login-screen">
        <div className="login-panel">
          <div className="eyebrow">BACK TO BLACK COFFEE</div>
          <h1>Coffee Cards</h1>
          <p>Staff login</p>

          <form onSubmit={handleLogin}>
            <label>
              Email address
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(event) => setLoginEmail(event.target.value)}
                placeholder="Your staff email"
              />
            </label>

            <label>
              Password
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(event) => setLoginPassword(event.target.value)}
                placeholder="Your password"
              />
            </label>

            {loginError && <p className="login-error">{loginError}</p>}

            <button className="primary-button" type="submit">
              Log in
            </button>
          </form>
        </div>
      </main>
    );
  }

  if (dataLoading) {
    return <div className="login-screen">Loading coffee records...</div>;
  }

  return (
    <main className="app-shell">
      <header className="topbar">
        <div>
          <div className="eyebrow">BACK TO BLACK COFFEE</div>
          <h1>Coffee Cards</h1>
          <p className="subtitle">
            Manage coffees, QR codes and printed cards.
          </p>
        </div>
        <div className="staff-actions">
  <span className="staff-label">STAFF TOOL</span>
  <span className="staff-email">{user.email}</span>
  <button className="small-button" onClick={handleLogout}>
    Log out
  </button>
</div>
      </header>

      {databaseError && (
  <div className="database-error">
    {databaseError}
  </div>
)}
      <section className="dashboard">
        <div className="stat-panel">
          <span className="stat-number">
            {coffees.filter((coffee) => coffee.active).length}
          </span>
          <span className="stat-label">Active coffees</span>
        </div>
        <div className="stat-panel">
          <span className="stat-number">{selected.length}</span>
          <span className="stat-label">Selected coffees</span>
        </div>
      </section>

      <section className="toolbar">
        <div>
          <h2>Your coffees</h2>
          <p>Manage the coffees currently available.</p>
        </div>
        <button className="primary-button" onClick={startNewCoffee}>
          + Add coffee
        </button>
      </section>

      <input
        className="search-input"
        type="search"
        placeholder="Search coffees…"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />

      <label className="sort-control">
        Sort by:
        <select
          value={sortOrder}
          onChange={(event) => setSortOrder(event.target.value)}
        >
          <option value="recent">Most recent</option>
          <option value="oldest">Oldest first</option>
          <option value="az">A–Z</option>
          <option value="za">Z–A</option>
        </select>
      </label>

      {showForm && (
        <section className="form-panel">
          <div className="form-heading">
            <h2>{editingId ? "Edit coffee" : "Add a coffee"}</h2>
            <button
              className="text-button"
              type="button"
              onClick={() => setShowForm(false)}
            >
              Cancel
            </button>
          </div>

          <form onSubmit={saveCoffee}>
            <label>
              Coffee name *
              <input
                required
                value={form.name}
                onChange={(event) => updateField("name", event.target.value)}
                placeholder="e.g. Colombia Excelso EP"
              />
            </label>

            <div className="form-grid">
              <label>
                Origin
                <input
                  value={form.origin}
                  onChange={(event) => updateField("origin", event.target.value)}
                  placeholder="e.g. Colombia"
                />
              </label>
              <label>
                Farms
                <input
                  value={form.farms}
                  onChange={(event) => updateField("farms", event.target.value)}
                  placeholder="e.g. Various farms"
                />
              </label>
              <label>
                Variety
                <input
                  value={form.variety}
                  onChange={(event) => updateField("variety", event.target.value)}
                  placeholder="e.g. Bourbon, Caturra"
                />
              </label>
              <label>
                Region
                <input
                  value={form.region}
                  onChange={(event) => updateField("region", event.target.value)}
                  placeholder="e.g. Huila"
                />
              </label>
              <label>
                Processing
                <input
                  value={form.process}
                  onChange={(event) => updateField("process", event.target.value)}
                  placeholder="e.g. Washed"
                />
              </label>
              <label>
                Harvest
                <input
                  value={form.harvest}
                  onChange={(event) => updateField("harvest", event.target.value)}
                  placeholder="e.g. 2025/26"
                />
              </label>
              <label>
                Altitude
                <input
                  value={form.altitude}
                  onChange={(event) => updateField("altitude", event.target.value)}
                  placeholder="e.g. 1860m"
                />
              </label>
              <label>
                Mouthfeel
                <input
                  value={form.mouthfeel}
                  onChange={(event) => updateField("mouthfeel", event.target.value)}
                  placeholder="e.g. Full body"
                />
              </label>
            </div>

            <label>
              Tasting notes
              <textarea
                value={form.tastingNotes}
                onChange={(event) =>
                  updateField("tastingNotes", event.target.value)
                }
                placeholder="e.g. Caramel, citrus, chocolate"
                rows="2"
              />
            </label>

            <label>
              Back to Black product page URL *
              <input
                required
                type="url"
                value={form.productUrl}
                onChange={(event) =>
                  updateField("productUrl", event.target.value)
                }
                placeholder="Paste the full product page link"
              />
            </label>

            <button className="primary-button" type="submit">
              {editingId ? "Save changes" : "Add coffee"}
            </button>
          </form>
        </section>
      )}

      <section className="coffee-list">
        {activeCoffees.length === 0 && (
          <p className="empty-message">No active coffees found.</p>
        )}

        {activeCoffees.map((coffee) => (
          <div className="coffee-row" key={coffee.id}>
            <input
              className="select-checkbox"
              type="checkbox"
              aria-label={`Select ${coffee.name} for printing`}
              checked={selected.includes(coffee.id)}
              onChange={() => toggleSelected(coffee.id)}
            />
            <div className="coffee-info">
              <strong>{coffee.name}</strong>
              <span>
                {[coffee.origin, coffee.process].filter(Boolean).join(" · ")}
              </span>
              <a href={coffee.productUrl} target="_blank" rel="noreferrer">
                View product page ↗
              </a>
            </div>
            <button className="small-button" onClick={() => startEdit(coffee)}>
              Edit
            </button>
            <button
              className="small-button deactivate-button"
              onClick={() => toggleActive(coffee.id)}
            >
              Deactivate
            </button>
            <button
              className="small-button delete-button"
              onClick={() => deleteCoffee(coffee)}
            >
              Delete
            </button>
          </div>
        ))}
      </section>

      {coffees.some((coffee) => !coffee.active) && (
        <details className="inactive-section">
          <summary>
            Inactive coffees ({coffees.filter((coffee) => !coffee.active).length})
          </summary>
          {coffees
            .filter((coffee) => !coffee.active)
            .map((coffee) => (
              <div className="inactive-row" key={coffee.id}>
                <span>{coffee.name}</span>
                <button
                  className="small-button"
                  onClick={() => toggleActive(coffee.id)}
                >
                  Reactivate
                </button>
                <button
                  className="small-button delete-button"
                  onClick={() => deleteCoffee(coffee)}
                >
                  Delete
                </button>
              </div>
            ))}
        </details>
      )}

      <section className="print-panel">
        <div>
          <h2>Print coffee cards</h2>
          <p>
            Select coffees and choose how many copies of each to print.
            Eight cards fit on each A4 sheet.
          </p>
        </div>

        <div className="print-actions">
          <button
            className="secondary-button"
            onClick={() => setSelected(sortedActiveCoffees.map((coffee) => coffee.id))}
          >
            Select all active
          </button>

          <label className="copies-control">
            Copies of each:
            <select
              value={copies}
              onChange={(event) => setCopies(Number(event.target.value))}
            >
              {[1, 2, 3, 4, 5, 6, 7, 8].map((number) => (
                <option key={number} value={number}>
                  {number}
                </option>
              ))}
            </select>
          </label>

          <button
            className="primary-button"
            disabled={cardsToPrint.length === 0}
            onClick={() => window.print()}
          >
            Print {cardsToPrint.length} card
            {cardsToPrint.length === 1 ? "" : "s"}
          </button>
        </div>

        {cardsToPrint.length > 0 && (
          <div className="print-preview">
            {printPages.map((page, pageIndex) => (
              <div className="print-page" key={pageIndex}>
                {page.map((coffee) => (
                  <CoffeeCard key={coffee.printId} coffee={coffee} />
                ))}
              </div>
            ))}
          </div>
        )}
      </section>

      <footer>COFFEE CARDS · INTERNAL STAFF TOOL</footer>
    </main>
  );
}

createRoot(document.getElementById("root")).render(<App />);
