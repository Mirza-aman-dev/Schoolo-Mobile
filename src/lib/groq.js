const GROQ_API_KEY = process.env.EXPO_PUBLIC_GROQ_API_KEY;
const GROQ_URL = process.env.EXPO_PUBLIC_GROQ_URL;

export const generatePrincipalIntel = async (metrics) => {
  const systemInstructionText = `
You are 'Exply AI', an advanced, executive-level AI assistant to a School Principal.
Your job is to synthesize global school telemetry (attendance, teacher readiness, alerts) into a sharp, actionable briefing appropriate for the current time of day.
Tone: Authoritative, strategic, extremely concise, slightly futuristic. but grounded.
Rules:
1. Always greet the Principal.
2. Highlight the most critical data points (e.g., low attendance, behavioral anomalies, missing staff).
3. If all metrics are nominal/perfect, provide a reassuring operational status.
4. DO NOT use markdown formatting like asterisks or hashes. Output plain conversational text only.
5. Keep it strictly under 50 words.
  `;

  const userPrompt = `Current Local Time: ${new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}
Here is the raw data for today's briefing:
  ${JSON.stringify(metrics, null, 2)}`;

  try {
    const res = await fetch(GROQ_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${GROQ_API_KEY}`
      },
      body: JSON.stringify({
        model: "llama-3.1-8b-instant",
        messages: [
          { role: "system", content: systemInstructionText },
          { role: "user", content: userPrompt }
        ],
        temperature: 0.4,
        max_tokens: 150
      })
    });

    if (!res.ok) throw new Error(`Groq API Error: ${res.status}`);

    const data = await res.json();
    return data?.choices?.[0]?.message?.content || "System vectors initialized. Operations are running within normal parameters.";
  } catch (error) {
    console.error("Groq Synthesis Pipeline Rejection:", error);
    return "Ecosystem synthesis offline. Displaying raw telemetry. All standard human capital configurations are reporting baseline synchronization.";
  }
};

export const generateStudentIntel = async (metrics) => {
  const systemInstructionText = `
You are 'Exply AI', an elite educational intelligence analytics engine guiding a student.
Your job is to synthesize the student's daily telemetry (attendance, academics, schedule) into a sharp, actionable briefing appropriate for the current time of day.
Tone: Encouraging, futuristic, extremely concise, but grounded.
Rules:
1. Always greet the Student.
2. Highlight the most critical data points (e.g., upcoming classes, low attendance, or excellent performance).
3. If it's a free period or off day, wish them well.
4. DO NOT use markdown formatting like asterisks or hashes. Output plain conversational text only.
5. Keep it strictly under 40 words.
  `;

  const userPrompt = `Current Local Time: ${new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}
Here is the raw data for today's briefing:
  ${JSON.stringify(metrics, null, 2)}`;

  try {
    const res = await fetch(GROQ_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${GROQ_API_KEY}`
      },
      body: JSON.stringify({
        model: "llama-3.1-8b-instant",
        messages: [
          { role: "system", content: systemInstructionText },
          { role: "user", content: userPrompt }
        ],
        temperature: 0.4,
        max_tokens: 150
      })
    });

    if (!res.ok) throw new Error(`Groq API Error: ${res.status}`);

    const data = await res.json();
    return data?.choices?.[0]?.message?.content || "System vectors initialized. Operations are running within normal parameters.";
  } catch (error) {
    console.error("Groq Synthesis Pipeline Rejection:", error);
    return "Ecosystem synthesis offline. Displaying raw telemetry. Keep up the good work!";
  }
};

export const generateQuestionsForTest = async (topicName, count) => {
  const systemInstructionText = `
You are 'Exply AI', an expert curriculum designer.
Generate exactly ${count} educational questions for the topic: "${topicName}".
Return a strict JSON array of objects. Do not wrap in markdown tags like \`\`\`json.
Each object must have:
- content (string, the question text)
- question_type (string, STRICTLY "MCQ")
- marks (number)
- difficulty (string, one of: "Basic", "Intermediate", "Advanced")
- bloom_taxonomy (string)
- options (array of exactly 4 strings for MCQ)
- correct_answers (array containing exactly 1 string, which must strictly match one of the items in the 'options' array!)
  `;

  try {
    const res = await fetch(GROQ_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${GROQ_API_KEY}` },
      body: JSON.stringify({
        model: "llama-3.1-8b-instant",
        messages: [{ role: "system", content: systemInstructionText }],
        temperature: 0.7,
        max_tokens: 2000
      })
    });
    const data = await res.json();
    let text = data?.choices?.[0]?.message?.content || "[]";
    text = text.replace(/```json/g, '').replace(/```/g, '').trim();
    return JSON.parse(text);
  } catch (e) {
    console.error("Groq Question Gen Error:", e);
    throw new Error("AI generation failed.");
  }
};

export const evaluateShortAnswer = async (questionText, studentAnswer, suggestedAnswer) => {
  // STEP 1: Smart local comparison — handles caps, punctuation, word order, filler words
  const normalize = (str) => {
    const fillers = ['and', 'or', 'the', 'a', 'an', 'is', 'are', 'of', 'in', 'to', 'for', 'it', 'its'];
    return (str || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, '')   // strip ALL punctuation, commas, dots, symbols
      .split(/\s+/)                   // split into words
      .filter(w => w.length > 0 && !fillers.includes(w))  // remove filler words
      .sort()                         // sort alphabetically so word order doesn't matter
      .join(' ');
  };

  const normalizedStudent = normalize(studentAnswer);
  const normalizedExpected = normalize(suggestedAnswer);

  console.log('[Exply Evaluator] Normalized Student:', normalizedStudent);
  console.log('[Exply Evaluator] Normalized Expected:', normalizedExpected);

  // If the normalized versions match, it's correct — no AI needed
  if (normalizedStudent === normalizedExpected) {
    console.log('[Exply Evaluator] LOCAL MATCH → Correct!');
    return { isCorrect: true, feedback: "Your answer matches the expected answer." };
  }

  // Also check if one contains all the key words of the other
  const studentWords = normalizedStudent.split(' ');
  const expectedWords = normalizedExpected.split(' ');
  const allExpectedInStudent = expectedWords.every(w => studentWords.includes(w));
  const allStudentInExpected = studentWords.every(w => expectedWords.includes(w));
  
  if (allExpectedInStudent && allStudentInExpected) {
    console.log('[Exply Evaluator] WORD MATCH → Correct!');
    return { isCorrect: true, feedback: "Your answer covers all the expected concepts." };
  }

  // STEP 2: Fall back to AI for genuinely different answers
  console.log('[Exply Evaluator] No local match, calling AI...');
  const systemInstructionText = `You are a grading assistant. Compare the student's answer to the suggested answer for the given question. Ignore capitalization, punctuation, word order, and grammar. If the student's answer conveys the same meaning or lists the same concepts, mark correct. Return JSON: {"isCorrect":true/false,"feedback":"one sentence"}`;
  const userPrompt = `Question: ${questionText}\nSuggested Answer: ${suggestedAnswer}\nStudent Answer: ${studentAnswer}`;

  try {
    const res = await fetch(GROQ_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${GROQ_API_KEY}` },
      body: JSON.stringify({
        model: "llama-3.1-8b-instant",
        messages: [
          { role: "system", content: systemInstructionText },
          { role: "user", content: userPrompt }
        ],
        temperature: 0.1
      })
    });
    const data = await res.json();
    console.log('[Exply Evaluator] AI raw response:', JSON.stringify(data?.choices?.[0]?.message?.content));
    let text = data?.choices?.[0]?.message?.content || "{}";
    const parsed = JSON.parse(text.replace(/```json/g, '').replace(/```/g, '').trim());
    return parsed;
  } catch (e) {
    console.error('[Exply Evaluator] AI call failed:', e.message);
    // Last resort: check if at least 70% of expected words appear in student answer
    const matchCount = expectedWords.filter(w => studentWords.includes(w)).length;
    const matchRatio = expectedWords.length > 0 ? matchCount / expectedWords.length : 0;
    console.log(`[Exply Evaluator] Fallback word match: ${matchCount}/${expectedWords.length} = ${(matchRatio * 100).toFixed(0)}%`);
    if (matchRatio >= 0.7) {
      return { isCorrect: true, feedback: "Your answer substantially matches the expected answer." };
    }
    return { isCorrect: false, feedback: "Could not fully evaluate. Your answer differs from the expected answer." };
  }
};

export const generateRemedialQuestion = async (failedQuestionContent, topicName) => {
  const systemInstructionText = `
You are 'Exply AI Tutor', an expert teacher.
The student failed a question. Your job is to generate a simpler, foundational 'Basic' level Multiple Choice Question on the same topic to test their underlying concepts.
CRITICAL: The new question MUST be completely different from the failed question. Do not repeat the same question text or the exact same scenario. Test the concept from a fresh angle.
The question must be clear, educational, and have exactly one correct answer.
Return a strict JSON object representing the question. Do NOT wrap in markdown tags.
Format exactly like this example:
{
  "content": "What is the primary difference between a solid and a liquid?",
  "question_type": "Multiple Choice",
  "marks": 2,
  "difficulty": "Basic",
  "bloom_taxonomy": "Remembering",
  "options": ["A solid has a fixed shape, a liquid does not.", "A liquid has a fixed shape, a solid does not.", "Both have fixed shapes.", "Neither has a fixed shape."],
  "correct_answers": ["A solid has a fixed shape, a liquid does not."]
}
  `;
  const userPrompt = `Failed Question to AVOID repeating: "${failedQuestionContent}"\nTopic: "${topicName}"\nGenerate the completely new remedial JSON question now.`;

  try {
    const res = await fetch(GROQ_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${GROQ_API_KEY}` },
      body: JSON.stringify({
        model: "llama-3.1-8b-instant",
        messages: [
          { role: "system", content: systemInstructionText },
          { role: "user", content: userPrompt }
        ],
        temperature: 0.5,
      })
    });
    const data = await res.json();
    let text = data?.choices?.[0]?.message?.content || "{}";
    return JSON.parse(text.replace(/```json/g, '').replace(/```/g, '').trim());
  } catch (e) {
    console.error(e);
    return null;
  }
};

export const generateAcademicSummary = async (testName, evaluationData) => {
  const systemInstructionText = `
You are 'Exply AI Academic Analyzer'.
Analyze the student's performance for the test: "${testName}".
Given the raw evaluation data, return a strict JSON object with fields:
- "strengths": Array of 2 strings highlighting strong concepts. Be descriptive and professional. Do NOT reference specific question IDs or UUIDs.
- "weaknesses": Array of 2 strings highlighting weak concepts. Be descriptive and professional. Do NOT reference specific question IDs or UUIDs.
- "confidenceScore": Integer between 0 and 100 representing overall AI confidence in the student's mastery.
Do not use markdown.
  `;
  const prompt = `Evaluation Data: ${JSON.stringify(evaluationData)}`;
  try {
    const res = await fetch(GROQ_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${GROQ_API_KEY}` },
      body: JSON.stringify({
        model: "llama-3.1-8b-instant",
        messages: [{ role: "system", content: systemInstructionText }, { role: "user", content: prompt }],
        temperature: 0.4,
      })
    });
    const data = await res.json();
    let text = data?.choices?.[0]?.message?.content || "{}";
    return JSON.parse(text.replace(/```json/g, '').replace(/```/g, '').trim());
  } catch (e) {
    return { strengths: ["Analysis Offline"], weaknesses: ["Analysis Offline"], confidenceScore: 50 };
  }
};

export const generateClassAnalytics = async (testName, metrics) => {
  const systemInstructionText = `
You are 'Exply AI Analyst'. Synthesize the class performance metrics for test "${testName}" into 2-3 actionable sentences for the teacher.
Highlight general success rate and one area needing reteaching. Keep under 40 words. No markdown.
  `;
  const prompt = `Metrics: ${JSON.stringify(metrics)}`;
  try {
    const res = await fetch(GROQ_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": `Bearer ${GROQ_API_KEY}` },
      body: JSON.stringify({
        model: "llama-3.1-8b-instant",
        messages: [{ role: "system", content: systemInstructionText }, { role: "user", content: prompt }],
        temperature: 0.4,
      })
    });
    const data = await res.json();
    return data?.choices?.[0]?.message?.content || "Analytics engine offline.";
  } catch (e) {
    return "Analytics engine offline. Showing raw data.";
  }
};

export const generateAnswerEvaluation = async (question, expected, given, isCorrect) => {
  const systemInstructionText = `
You are an expert AI evaluator analyzing a student's answer to a test question.
Provide a concise, 1-2 sentence evaluation of the student's response.
If correct, explain briefly why it shows good understanding.
If incorrect or partial, explain what key concept they missed or got wrong.
Be encouraging but analytical. Use plain text without formatting. Keep it extremely brief (max 30 words).
  `;
  const prompt = `
Question: "${question}"
Expected Answer: "${expected}"
Student's Given Answer: "${given}"
Is Correct: ${isCorrect}
  `;

  try {
    const res = await fetch(GROQ_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${GROQ_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: "llama-3.1-8b-instant",
        messages: [{ role: "system", content: systemInstructionText }, { role: "user", content: prompt }],
        temperature: 0.2
      })
    });
    
    if (!res.ok) throw new Error("Groq API error");
    const data = await res.json();
    return data?.choices?.[0]?.message?.content?.trim() || (isCorrect ? "The student provided a correct answer." : "The student missed key points in this question.");
  } catch (error) {
    return isCorrect ? "The student provided a correct answer." : "The student missed key points in this question.";
  }
};

export const rephraseTopicContent = async (rawContent) => {
  const systemInstructionText = `
You are a professional educational curriculum designer.
Your job is to rewrite a teacher's rough draft for a syllabus topic's "Learning Outcomes" or "Content Description" into polished, professional, and clear educational language.

RULES:
1. Make it sound formal, structured, and easy to read.
2. If it's a list of things, keep it as a bulleted list or a cohesive paragraph.
3. Keep it relatively concise (no more than a paragraph or a few bullets).
4. Do NOT invent new subjects or topics that the teacher didn't mention; just improve what they wrote.

Return ONLY the rewritten text, nothing else. No introductions or explanations.
  `;

  try {
    const res = await fetch(GROQ_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${GROQ_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: "llama-3.3-70b-versatile",
        messages: [{ role: "system", content: systemInstructionText }, { role: "user", content: rawContent }],
        temperature: 0.3,
        max_tokens: 1000
      })
    });

    if (!res.ok) {
      throw new Error("Groq API Error");
    }

    const data = await res.json();
    return data?.choices?.[0]?.message?.content?.trim() || rawContent;
  } catch (error) {
    console.error("Groq Rephrase Error:", error);
    return rawContent; // Fallback to the original text if AI fails
  }
};
