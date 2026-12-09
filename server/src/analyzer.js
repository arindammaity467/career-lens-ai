const SKILLS = [
  "JavaScript", "TypeScript", "React", "Node.js", "Express", "MongoDB", "SQL",
  "Python", "Java", "C++", "C#", "Go", "Ruby", "PHP", "AWS", "Azure", "GCP",
  "Docker", "Kubernetes", "GraphQL", "REST", "HTML", "CSS", "Next.js", "Vue",
  "Angular", "Redis", "PostgreSQL", "MySQL", "Git", "Linux", "Machine Learning",
  "Natural Language Processing", "Data Analysis", "Tableau", "Figma", "Agile",
  "Project Management", "Communication", "Leadership", "Excel", "Power BI",
  "TensorFlow", "PyTorch", "CI/CD", "Selenium", "Jest", "Cypress",
];

const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "by", "for", "from", "in", "is",
  "it", "of", "on", "or", "our", "the", "to", "with", "you", "your", "we",
  "will", "years", "year", "ability", "experience", "including", "required",
  "preferred", "work", "working", "role", "team", "strong", "proven",
]);

function tokenize(text) {
  return (text.toLowerCase().match(/[a-z0-9+#]+(?:\.[a-z0-9+#]+)*/g) || [])
    .filter((term) => term.length > 1 && !STOP_WORDS.has(term));
}

function splitIntoChunks(text) {
  const chunks = text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((text) => text.trim())
    .filter(Boolean);
  const groupSize = Math.ceil(chunks.length / 200);
  if (groupSize <= 1) return chunks;
  const grouped = [];
  for (let index = 0; index < chunks.length; index += groupSize) {
    grouped.push(chunks.slice(index, index + groupSize).join(" "));
  }
  return grouped;
}

function extractSkills(text) {
  const normalized = text.toLowerCase();
  return SKILLS.filter((skill) => {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|[^a-z0-9+#])${escaped.toLowerCase()}($|[^a-z0-9+#])`, "i").test(normalized);
  });
}

function similarity(query, document, idf) {
  const queryTerms = new Set(tokenize(query));
  const documentTerms = new Set(tokenize(document));
  if (!queryTerms.size || !documentTerms.size) return 0;
  let intersection = 0;
  let queryWeight = 0;
  let documentWeight = 0;
  for (const term of queryTerms) {
    const weight = idf.get(term) || 1;
    queryWeight += weight ** 2;
    if (documentTerms.has(term)) intersection += weight ** 2;
  }
  for (const term of documentTerms) {
    documentWeight += (idf.get(term) || 1) ** 2;
  }
  return intersection / (Math.sqrt(queryWeight) * Math.sqrt(documentWeight));
}

function rankEvidence(requirement, chunks, idf) {
  return chunks
    .map((text) => ({ text, relevance: similarity(requirement, text, idf) }))
    .filter((item) => item.relevance > 0)
    .sort((a, b) => b.relevance - a.relevance)
    .slice(0, 3)
    .map((item) => ({ ...item, relevance: Math.round(item.relevance * 100) }));
}

export function analyzeResume({ resumeText, jobDescription }) {
  const resumeChunks = splitIntoChunks(resumeText);
  const requirements = splitIntoChunks(jobDescription);
  const jobSkills = extractSkills(jobDescription);
  const resumeSkills = extractSkills(resumeText);
  const allTerms = [...new Set([...tokenize(resumeText), ...tokenize(jobDescription)])];
  const documentFrequency = new Map();
  for (const terms of resumeChunks.map((chunk) => new Set(tokenize(chunk)))) {
    for (const term of terms) {
      documentFrequency.set(term, (documentFrequency.get(term) || 0) + 1);
    }
  }
  const idf = new Map(allTerms.map((term) => [
    term,
    1 + Math.log((resumeChunks.length + 1) / ((documentFrequency.get(term) || 0) + 1)),
  ]));
  const skills = jobSkills.map((skill) => {
    const matched = resumeSkills.includes(skill);
    const evidence = matched
      ? rankEvidence(skill, resumeChunks, idf)
      : [];
    return { name: skill, matched, evidence: evidence[0]?.text || "" };
  });

  const evidence = requirements
    .map((requirement) => ({
      requirement,
      matches: rankEvidence(requirement, resumeChunks, idf),
    }))
    .filter((item) => tokenize(item.requirement).length > 0);

  const skillCoverage = jobSkills.length
    ? skills.filter((skill) => skill.matched).length / jobSkills.length
    : 0;
  const evidenceCoverage = evidence.length
    ? evidence.filter((item) => item.matches.length > 0).length / evidence.length
    : 0;
  const score = Math.round((skillCoverage * 0.65 + evidenceCoverage * 0.35) * 100);
  const missingSkills = skills.filter((skill) => !skill.matched).map((skill) => skill.name);
  const strengths = skills.filter((skill) => skill.matched).map((skill) => skill.name);
  const recommendations = missingSkills.length
    ? [
        `Address ${missingSkills.slice(0, 3).join(", ")} with relevant projects, training, or transferable experience if you have it.`,
        "Tailor your resume summary and most relevant bullets to the role's priorities.",
      ]
    : [
        "Your listed skills align well with this role; strengthen your application with quantified outcomes.",
        "Prioritize the resume evidence that most directly supports the job's core responsibilities.",
      ];

  return {
    score,
    strengths,
    gaps: missingSkills,
    skills,
    evidence,
    recommendations,
    summary: jobSkills.length
      ? `Your resume explicitly matches ${skills.filter((skill) => skill.matched).length} of ${jobSkills.length} skills identified in this job description.`
      : "No known skills were detected in the job description. Compare the retrieved evidence below and add specific requirements for a more useful match.",
  };
}
