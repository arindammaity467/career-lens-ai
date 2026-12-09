import { useEffect, useState } from "react";

async function request(path, options, accessToken) {
  const response = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(accessToken ? { Authorization: "Bearer " + accessToken } : {}),
      ...options?.headers,
    },
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

function App() {
  const [form, setForm] = useState({ candidateName: "", resumeText: "", jobDescription: "" });
  const [analysis, setAnalysis] = useState(null);
  const [history, setHistory] = useState([]);
  const [aiProvider, setAiProvider] = useState("local");
  const [authRequired, setAuthRequired] = useState(false);
  const [accessToken, setAccessToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const loadHistory = (token = "") => request("/api/analyses", undefined, token).then(setHistory).catch(() => setHistory([]));
  useEffect(() => {
    request("/api/health").then((status) => {
      setAiProvider(status.aiProvider);
      setAuthRequired(status.authRequired);
      if (!status.authRequired) loadHistory();
    }).catch(() => {});
  }, []);

  const update = (event) => setForm({ ...form, [event.target.name]: event.target.value });
  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const saved = await request("/api/analyze", {
        method: "POST",
        body: JSON.stringify(form),
      }, accessToken);
      setAnalysis(saved);
      loadHistory(accessToken);
    } catch (problem) {
      setError(problem.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Career Lens home">
          <span className="brand-mark">C</span>
          <span>career<span className="brand-light">lens</span><sup>AI</sup></span>
        </a>
        <div className="privacy-note"><span className="privacy-dot" /> Private workspace</div>
      </header>

      <section className="intro">
        <p className="eyebrow">YOUR NEXT MOVE, IN FOCUS</p>
        <h1>Find the signal in your<br /><span>next opportunity.</span></h1>
        <p className="intro-copy">See how your experience lines up with the role—and what to do next.</p>
      </section>

      <div className="workspace">
        <form className="input-card" onSubmit={submit}>
          <div className="card-heading">
            <div><p className="eyebrow">CAREER MATCH</p><h2>Bring your documents</h2></div>
            <span className="step-badge">01</span>
          </div>
          {authRequired && <>
            <label className="field-label" htmlFor="accessToken">Workspace access token <span>Required</span></label>
            <input id="accessToken" type="password" value={accessToken} onChange={(event) => setAccessToken(event.target.value)} placeholder="Enter your workspace token" autoComplete="off" required />
          </>}
          <label className="field-label" htmlFor="candidateName">Your name <span>Optional</span></label>
          <input id="candidateName" name="candidateName" value={form.candidateName} onChange={update} placeholder="e.g. Alex Morgan" maxLength="120" />
          <label className="field-label" htmlFor="resumeText">Resume <span>Paste text</span></label>
          <textarea id="resumeText" name="resumeText" value={form.resumeText} onChange={update} placeholder="Paste your resume text here. Include your experience, skills, and accomplishments..." required minLength="40" maxLength="50000" rows="8" />
          <div className="character-count">{form.resumeText.length.toLocaleString()} / 50,000</div>
          <label className="field-label" htmlFor="jobDescription">Job description <span>Paste text</span></label>
          <textarea id="jobDescription" name="jobDescription" value={form.jobDescription} onChange={update} placeholder="Paste the role description you want to explore..." required minLength="40" maxLength="30000" rows="7" />
          <div className="character-count">{form.jobDescription.length.toLocaleString()} / 30,000</div>
          {error && <p className="error-message" role="alert">{error}</p>}
          <button className="analyze-button" type="submit" disabled={busy}>
            {busy ? "Finding your fit…" : <>Reveal my fit <span aria-hidden="true">↗</span></>}
          </button>
          <p className="privacy-copy">{aiProvider === "openai" ? "Retrieved resume excerpts are sent to the configured OpenAI model." : "Analysis stays on this server; no external AI provider is used."}</p>
        </form>

        <section className="results-column" aria-live="polite">
          {analysis ? (
            <AnalysisResult analysis={analysis} />
          ) : (
            <div className="empty-card">
              <div className="orbit" aria-hidden="true"><span>✳</span><i>✦</i><b>·</b></div>
              <p className="eyebrow">A CLEARER CAREER PICTURE</p>
              <h2>Good work deserves<br />to be seen.</h2>
              <p>Match your experience to a role, find your strongest evidence, and spot the next step.</p>
              <div className="process-list">
                <span><i>1</i> Compare your skills</span>
                <span><i>2</i> Surface relevant evidence</span>
                <span><i>3</i> Get practical next steps</span>
              </div>
            </div>
          )}
          {history.length > 0 && (
            <div className="history-card">
              <p className="eyebrow">RECENT ANALYSES</p>
              {history.slice(0, 4).map((item) => (
                <button className="history-row" key={item.id} onClick={() => setAnalysis(item)}>
                  <span>{item.candidateName || "Resume analysis"}<small>{new Date(item.createdAt).toLocaleDateString()}</small></span>
                  <strong>{item.result.score}% <span>↗</span></strong>
                </button>
              ))}
            </div>
          )}
        </section>
      </div>
      <footer><span>CAREER LENS AI</span><span>Insight that moves you forward.</span></footer>
    </main>
  );
}

function AnalysisResult({ analysis }) {
  const result = analysis.result;
  return (
    <div className="result-stack">
      <section className="score-card">
        <div className="result-title"><div><p className="eyebrow">YOUR ROLE ALIGNMENT</p><h2>{analysis.candidateName ? `${analysis.candidateName}'s snapshot` : "Your snapshot"}</h2></div><span className="step-badge">02</span></div>
        <div className="score-layout">
          <div className="score-ring" style={{ "--score": `${result.score * 3.6}deg` }}><div><strong>{result.score}</strong><span>FIT SCORE</span></div></div>
          <div className="score-copy"><h3>{result.score >= 75 ? "Strong alignment" : result.score >= 45 ? "Promising overlap" : "Room to grow"}</h3><p>{result.summary}</p></div>
        </div>
        <div className="score-legend"><span><i className="green-dot" /> Skills alignment</span><span><i className="lavender-dot" /> Evidence match</span></div>
      </section>

      <section className="detail-card">
        <p className="eyebrow">SKILLS THAT STAND OUT</p>
        <div className="skill-list">
          {result.strengths.length ? result.strengths.map((skill) => <span className="skill-chip matched" key={skill}>✓ {skill}</span>) : <p className="muted">No explicit skill matches found yet.</p>}
        </div>
        {result.gaps.length > 0 && <>
          <p className="eyebrow gap-heading">SKILLS TO ADDRESS</p>
          <div className="skill-list">{result.gaps.map((skill) => <span className="skill-chip gap" key={skill}>＋ {skill}</span>)}</div>
        </>}
      </section>

      <section className="detail-card evidence-card">
        <p className="eyebrow">RETRIEVED RESUME EVIDENCE</p>
        <p className="section-description">Relevant lines from your resume, matched to role requirements.</p>
        {result.evidence.filter((item) => item.matches.length).slice(0, 4).map((item) => (
          <div className="evidence-item" key={item.requirement}>
            <div className="evidence-requirement"><span>ROLE ASKS</span><p>{item.requirement}</p></div>
            <div className="evidence-quote"><span>YOUR EXPERIENCE</span><p>“{item.matches[0].text}”</p></div>
          </div>
        ))}
        {!result.evidence.some((item) => item.matches.length) && <p className="muted">No close text matches found. Add more detail to your resume to surface supporting evidence.</p>}
      </section>

      <section className="detail-card next-steps">
        <p className="eyebrow">YOUR NEXT STEPS</p>
        {result.recommendations.map((recommendation, index) => <p key={recommendation}><span>{String(index + 1).padStart(2, "0")}</span>{recommendation}</p>)}
      </section>
      <p className="disclaimer">This is an evidence-based guide, not a hiring decision. Review every suggestion and keep only what reflects your real experience.</p>
    </div>
  );
}

export default App;
