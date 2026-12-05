import React, { useState, useEffect } from 'react';
import { 
  View, Text, StyleSheet, ScrollView, TouchableOpacity, 
  ActivityIndicator, Alert
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useBottomTabBarHeight } from '@react-navigation/bottom-tabs';
import { Feather, MaterialIcons, FontAwesome5 } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../../lib/supabase';
import Animated, { FadeInUp, FadeIn, FadeOut } from 'react-native-reanimated';
import * as Print from 'expo-print';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';

// Using exact same GROQ config from web
const GROQ_API_KEY = process.env.EXPO_PUBLIC_GROQ_API_KEY || (process.env.EXPO_PUBLIC_GROQ_API_KEY || '');
const GROQ_URL = process.env.EXPO_PUBLIC_GROQ_URL || "https://api.groq.com/openai/v1/chat/completions";

const theme = {
  background: '#131313',
  primary: '#6366f1', // Indigo
  surface: '#1c1b1b',
  onSurface: '#e5e2e1',
  onSurfaceVariant: '#a1a1aa',
  emerald: '#10b981',
  amber: '#f59e0b',
  rose: '#fb7185',
  border: 'rgba(255,255,255,0.05)'
};

export default function StudentResultsScreen() {
  const insets = useSafeAreaInsets();
  const tabBarHeight = useBottomTabBarHeight();
  
  const [currentUser, setCurrentUser] = useState(null);
  const [studentData, setStudentData] = useState(null);
  const [terms, setTerms] = useState([]);
  const [records, setRecords] = useState([]);
  
  const [selectedTerm, setSelectedTerm] = useState(null);
  const [matrix, setMatrix] = useState(null);
  const [aiSummary, setAiSummary] = useState(null);
  
  const [isLoading, setIsLoading] = useState(true);
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);

  // Final Results
  const [finalResult, setFinalResult] = useState(null);
  const [isFinalDownloading, setIsFinalDownloading] = useState(false);

  useEffect(() => {
    const init = async () => {
      const stored = await AsyncStorage.getItem('currentUser');
      if (stored) setCurrentUser(JSON.parse(stored));
    };
    init();
  }, []);

  useEffect(() => {
    if (currentUser?.id) fetchResultsData();
  }, [currentUser]);

  const fetchResultsData = async () => {
    setIsLoading(true);
    try {
      const { data: student } = await supabase
        .from('students')
        .select('*, classes(class_name)')
        .eq('id', currentUser.id)
        .single();
      
      setStudentData(student);

      const { data: pubTerms } = await supabase
        .from('academic_terms')
        .select('*')
        .eq('school_id', currentUser.school_id)
        .eq('is_published', true)
        .order('created_at', { ascending: false });

      const applicableTerms = (pubTerms || []).filter(t => {
        if (!t.applicable_classes) return false;
        return t.applicable_classes.some(c => String(c) === String(student.class_id));
      });
      setTerms(applicableTerms);

      const termNames = applicableTerms.map(t => t.term_name);
      if (termNames.length > 0) {
        const { data: recs } = await supabase
          .from('academic_records')
          .select('*')
          .eq('student_id', currentUser.id)
          .eq('school_id', currentUser.school_id)
          .in('assessment_type', termNames)
          .ilike('remarks', '%Term Evaluation via System%');
        setRecords(recs || []);
      }

      // Check for final results
      const { data: finalRes } = await supabase
        .from('final_results')
        .select('*')
        .eq('school_id', currentUser.school_id)
        .eq('is_active', true)
        .maybeSingle();
      setFinalResult(finalRes);

    } catch (error) {
      Alert.alert("Error", "Could not fetch results data.");
    }
    setIsLoading(false);
  };

  const getTermAggregate = (termName) => {
    const termRecs = records.filter(r => r.assessment_type === termName);
    if (termRecs.length === 0) return 0;
    let earned = 0;
    let possible = 0;
    termRecs.forEach(r => {
      earned += parseFloat(r.score_obtained || 0);
      possible += parseFloat(r.total_score || 0);
    });
    return possible > 0 ? ((earned / possible) * 100).toFixed(1) : 0;
  };

  const openTermDetails = (term) => {
    const termRecs = records.filter(r => r.assessment_type === term.term_name);
    const subjectsMap = {};

    termRecs.forEach(rec => {
      const parts = rec.title.split('-');
      if (parts.length < 2) return;
      const subj = parts[0].trim();
      const field = parts.slice(1).join('-').trim().replace(/\s+/g, ' ');

      if (!subjectsMap[subj]) subjectsMap[subj] = { subject: subj, fields: {}, totalObtained: 0, totalMax: 0 };
      const obtained = parseFloat(rec.score_obtained || 0);
      const max = parseFloat(rec.total_score || 0);

      subjectsMap[subj].fields[field] = { obtained, max };
      subjectsMap[subj].totalObtained += obtained;
      subjectsMap[subj].totalMax += max;
    });

    let overallObtained = 0;
    let overallMax = 0;
    const subjectsData = Object.values(subjectsMap).map(s => {
      overallObtained += s.totalObtained;
      overallMax += s.totalMax;
      return {
        ...s,
        percentage: s.totalMax > 0 ? ((s.totalObtained / s.totalMax) * 100).toFixed(1) : 0
      };
    });

    const overallPercentage = overallMax > 0 ? ((overallObtained / overallMax) * 100).toFixed(1) : 0;

    const builtMatrix = {
      fields: term.evaluation_fields.map(f => f.name.trim().replace(/\s+/g, ' ')),
      subjects: subjectsData,
      overallObtained,
      overallMax,
      overallPercentage
    };

    setMatrix(builtMatrix);
    setSelectedTerm(term);
    setAiSummary(null);
    generateAISummary(builtMatrix, term.term_name);
  };

  const generateAISummary = async (matrixData, termName) => {
    setIsGeneratingAI(true);
    try {
      const prompt = `
      You are a highly encouraging, professional Head Master AI assistant.
      Generate a concise, 3-paragraph report card summary for a student named ${studentData?.full_name} for their ${termName}.
      
      Data:
      Overall Percentage: ${matrixData.overallPercentage}%
      Subject Performance:
      ${matrixData.subjects.map(s => `- ${s.subject}: ${s.percentage}% (${s.totalObtained}/${s.totalMax})`).join('\n')}
      
      Requirements:
      1. Paragraph 1: Express appreciation and give an overview of their total performance.
      2. Paragraph 2: Highlight their strongest subject(s).
      3. Paragraph 3: Suggest an improvement message specifying which subject(s) or areas they should focus/study more on.
      
      Keep it strictly under 150 words. Do NOT include greetings like "Good morning". Just output the paragraphs.`;

      const res = await fetch(GROQ_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": `Bearer ${GROQ_API_KEY}` },
        body: JSON.stringify({
          model: "llama-3.3-70b-versatile",
          messages: [{ role: "user", content: prompt }],
          temperature: 0.6,
          max_tokens: 300
        })
      });

      if (res.ok) {
        const data = await res.json();
        setAiSummary(data.choices[0].message.content.trim());
      } else {
        throw new Error("API Error");
      }
    } catch (error) {
      setAiSummary("An error occurred while generating the AI summary. Please consult your teachers directly for detailed feedback.");
    }
    setIsGeneratingAI(false);
  };

  const handleDownloadPDF = async () => {
    if (!matrix || !selectedTerm || !studentData) return;
    setIsDownloading(true);

    try {
      let tableRowsHtml = matrix.subjects.map(subj => {
        let cells = `<td style="padding: 10px; border-bottom: 1px solid #e2e8f0; font-weight: bold;">${subj.subject}</td>`;
        matrix.fields.forEach(field => {
          const marks = subj.fields[field];
          cells += `<td style="padding: 10px; border-bottom: 1px solid #e2e8f0; text-align: center;">${marks ? `${marks.obtained}/${marks.max}` : '-'}</td>`;
        });
        cells += `<td style="padding: 10px; border-bottom: 1px solid #e2e8f0; text-align: center; font-weight: bold; color: #4338ca;">${subj.totalObtained}/${subj.totalMax}</td>`;
        cells += `<td style="padding: 10px; border-bottom: 1px solid #e2e8f0; text-align: center; font-weight: bold; color: #059669;">${subj.percentage}%</td>`;
        return `<tr>${cells}</tr>`;
      }).join('');

      // Overall Row
      let overallCells = `<td style="padding: 12px 10px; border-bottom: 2px solid #94a3b8; font-weight: bold; background-color: #f1f5f9;">OVERALL AGGREGATE</td>`;
      matrix.fields.forEach(() => {
        overallCells += `<td style="padding: 12px 10px; border-bottom: 2px solid #94a3b8; background-color: #f1f5f9;"></td>`;
      });
      overallCells += `<td style="padding: 12px 10px; border-bottom: 2px solid #94a3b8; text-align: center; font-weight: bold; color: #4338ca; background-color: #f1f5f9;">${matrix.overallObtained}/${matrix.overallMax}</td>`;
      overallCells += `<td style="padding: 12px 10px; border-bottom: 2px solid #94a3b8; text-align: center; font-weight: bold; color: #059669; background-color: #f1f5f9; font-size: 16px;">${matrix.overallPercentage}%</td>`;
      
      const html = `
        <html>
          <head>
            <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, minimum-scale=1.0, user-scalable=no" />
            <style>
              body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; padding: 40px; color: #0f172a; }
              h1 { font-size: 28px; margin-bottom: 4px; color: #3730a3; text-align: center; }
              h2 { font-size: 18px; margin-top: 0; margin-bottom: 20px; color: #0f172a; text-align: center; font-weight: normal; }
              .info { font-size: 12px; color: #475569; margin-bottom: 6px; }
              hr { border: 0; border-top: 1px solid #e2e8f0; margin-bottom: 30px; margin-top: 20px; }
              table { width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 40px; }
              th { background-color: #4f46e5; color: white; padding: 12px 10px; text-align: center; font-size: 11px; font-weight: bold; text-transform: uppercase; }
              th:first-child { text-align: left; }
              .ai-box { background-color: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 20px; }
              .ai-title { color: #10b981; font-size: 14px; font-weight: bold; margin-bottom: 10px; }
              .ai-content { color: #334155; font-size: 11px; line-height: 1.6; }
            </style>
          </head>
          <body>
            <h1>Term Report Card</h1>
            <h2>${selectedTerm.term_name}</h2>
            
            <div class="info"><b>Student Name:</b> ${studentData.full_name}</div>
            <div class="info"><b>Roll Number:</b> ${studentData.roll_number}</div>
            <div class="info"><b>Class:</b> ${studentData.classes?.class_name}</div>
            
            <hr />
            
            <table>
              <thead>
                <tr>
                  <th>Subject</th>
                  ${matrix.fields.map(f => `<th>${f}</th>`).join('')}
                  <th style="background-color: #312e81;">Total</th>
                  <th style="background-color: #064e3b;">%</th>
                </tr>
              </thead>
              <tbody>
                ${tableRowsHtml}
                <tr>${overallCells}</tr>
              </tbody>
            </table>

            <div class="ai-box">
              <div class="ai-title">✨ AI Performance Synthesis</div>
              <div class="ai-content">${aiSummary ? aiSummary.replace(/\n/g, '<br/>') : 'Summary unavailable.'}</div>
            </div>
            
            <div style="text-align: center; color: #94a3b8; font-size: 9px; margin-top: 30px;">
              Generated securely by Schoolo Ecosystem
            </div>
          </body>
        </html>
      `;

      const { base64 } = await Print.printToFileAsync({ html, base64: true });
      const cleanStudentName = studentData.full_name.replace(/[^a-zA-Z0-9]/g, '_');
      const cleanTermName = selectedTerm.term_name.replace(/[^a-zA-Z0-9]/g, '_');
      const newUri = `${FileSystem.documentDirectory}${cleanStudentName}_${cleanTermName}_Report.pdf`;
      
      await FileSystem.writeAsStringAsync(newUri, base64, { encoding: FileSystem.EncodingType.Base64 });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(newUri);
      } else {
        Alert.alert('Error', 'Sharing is not available on this device');
      }
    } catch (error) {
      Alert.alert('Download Failed', error.message);
    }
    setIsDownloading(false);
  };

  // =============================================
  // FINAL ACADEMIC RESULT PDF GENERATOR
  // =============================================
  const handleFinalResultDownload = async () => {
    if (!studentData || !finalResult) return;
    setIsFinalDownloading(true);

    try {
      // 1) Fetch ALL academic records
      const allTermNames = finalResult.term_names || [];
      const { data: allRecordsData } = await supabase
        .from('academic_records')
        .select('*, teachers(full_name)')
        .eq('student_id', currentUser.id)
        .eq('school_id', currentUser.school_id)
        .order('created_at', { ascending: false });

      const allRecords = (allRecordsData || []).filter(r => allTermNames.includes(r.assessment_type) && r.remarks?.includes('Term Evaluation via System'));
      const manualRecords = (allRecordsData || []).filter(r => !r.remarks?.includes('Term Evaluation via System'));

      // 2) Fetch online test attempts
      const { data: testAttempts } = await supabase
        .from('student_test_attempts')
        .select('*, tests(test_name, max_marks, topics(topic_name))')
        .eq('student_id', currentUser.id)
        .in('status', ['Submitted', 'Approved']);

      // 3) Fetch behavioral remarks
      const { data: remarks } = await supabase
        .from('student_remarks')
        .select('*, teachers(full_name, subject)')
        .eq('student_id', currentUser.id)
        .order('created_at', { ascending: false });

      // 4) Fetch parent info
      const { data: parentLink } = await supabase
        .from('parents')
        .select('*')
        .eq('student_id', currentUser.id)
        .maybeSingle();

      const parentName = parentLink?.parent_names || parentLink?.father_name || parentLink?.mother_name || 'N/A';
      const parentPhone = parentLink?.contact_number || 'N/A';
      
      const { data: schoolData } = await supabase
        .from('schools')
        .select('school_name')
        .eq('school_id', currentUser.school_id)
        .maybeSingle();
      const schoolName = schoolData?.school_name || 'Schoolo Academy';
      
      const className = studentData.classes?.class_name || 'N/A';
      const rollNo = studentData.roll_number || 'N/A';

      // 5) Build the marks matrix for ALL terms combined
      const subjectsMap = {};
      (allRecords || []).forEach(rec => {
        const parts = rec.title.split('-');
        if (parts.length < 2) return;
        const subj = parts[0].trim();
        const termName = rec.assessment_type;
        if (!subjectsMap[subj]) subjectsMap[subj] = {};
        if (!subjectsMap[subj][termName]) subjectsMap[subj][termName] = { obtained: 0, max: 0 };
        subjectsMap[subj][termName].obtained += parseFloat(rec.score_obtained || 0);
        subjectsMap[subj][termName].max += parseFloat(rec.total_score || 0);
      });

      const subjects = Object.keys(subjectsMap);

      // Build HTML table rows for marks
      let marksTableRows = '';
      let grandObtained = 0, grandMax = 0;
      subjects.forEach(subj => {
        let row = `<td style="padding:10px 12px;border:1px solid #e2e8f0;font-weight:600;color:#1e293b;background:#fafbfc;">${subj}</td>`;
        let subjTotal = 0, subjMax = 0;
        allTermNames.forEach(term => {
          const d = subjectsMap[subj]?.[term];
          if (d) {
            row += `<td style="padding:10px;border:1px solid #e2e8f0;text-align:center;color:#334155;">${d.obtained}/${d.max}</td>`;
            subjTotal += d.obtained;
            subjMax += d.max;
          } else {
            row += `<td style="padding:10px;border:1px solid #e2e8f0;text-align:center;color:#94a3b8;">-</td>`;
          }
        });
        grandObtained += subjTotal;
        grandMax += subjMax;
        const pct = subjMax > 0 ? ((subjTotal / subjMax) * 100).toFixed(1) : '0.0';
        row += `<td style="padding:10px;border:1px solid #e2e8f0;text-align:center;font-weight:700;color:#4338ca;background:#eef2ff;">${subjTotal}/${subjMax}</td>`;
        row += `<td style="padding:10px;border:1px solid #e2e8f0;text-align:center;font-weight:700;color:#059669;background:#ecfdf5;">${pct}%</td>`;
        marksTableRows += `<tr>${row}</tr>`;
      });

      const grandPct = grandMax > 0 ? ((grandObtained / grandMax) * 100).toFixed(1) : '0.0';
      let grandRow = `<td style="padding:12px;border:2px solid #94a3b8;font-weight:800;background:#f1f5f9;color:#0f172a;">GRAND TOTAL</td>`;
      allTermNames.forEach(() => { grandRow += `<td style="padding:12px;border:2px solid #94a3b8;background:#f1f5f9;"></td>`; });
      grandRow += `<td style="padding:12px;border:2px solid #94a3b8;text-align:center;font-weight:800;color:#312e81;background:#e0e7ff;font-size:14px;">${grandObtained}/${grandMax}</td>`;
      grandRow += `<td style="padding:12px;border:2px solid #94a3b8;text-align:center;font-weight:800;color:#047857;background:#d1fae5;font-size:14px;">${grandPct}%</td>`;

      // 6) Build online test table
      let testTableRows = '';
      (testAttempts || []).forEach(att => {
        testTableRows += `<tr>
          <td style="padding:8px 12px;border:1px solid #e2e8f0;color:#334155;">${att.tests?.test_name || 'Unknown'}</td>
          <td style="padding:8px 12px;border:1px solid #e2e8f0;color:#475569;text-align:center;">${att.tests?.topics?.topic_name || '-'}</td>
          <td style="padding:8px 12px;border:1px solid #e2e8f0;text-align:center;font-weight:600;color:#4338ca;">${att.total_marks || 0} / ${att.tests?.max_marks || 0}</td>
          <td style="padding:8px 12px;border:1px solid #e2e8f0;text-align:center;font-weight:600;color:#059669;">${att.mastery_percentage || 0}%</td>
        </tr>`;
      });

      // 6.5) Build manual records table
      let manualRecordsTableRows = '';
      (manualRecords || []).forEach(rec => {
        const dateStr = new Date(rec.created_at).toLocaleDateString();
        manualRecordsTableRows += `<tr>
          <td style="padding:8px 12px;border:1px solid #e2e8f0;color:#334155;">${dateStr}</td>
          <td style="padding:8px 12px;border:1px solid #e2e8f0;color:#334155;">${rec.title || '-'}</td>
          <td style="padding:8px 12px;border:1px solid #e2e8f0;color:#475569;text-align:center;">${rec.assessment_type || '-'}</td>
          <td style="padding:8px 12px;border:1px solid #e2e8f0;text-align:center;font-weight:600;color:#4338ca;">${rec.score_obtained || 0} / ${rec.total_score || 0}</td>
          <td style="padding:8px 12px;border:1px solid #e2e8f0;color:#475569;">${rec.remarks || '-'}</td>
          <td style="padding:8px 12px;border:1px solid #e2e8f0;color:#334155;">${rec.teachers?.full_name || '-'}</td>
        </tr>`;
      });

      // 7) Build behavioral tracking table
      let behaviorTableRows = '';
      (remarks || []).forEach(rem => {
        const dateStr = new Date(rem.created_at).toLocaleDateString();
        const typeColor = rem.sentiment === 'Positive' ? '#059669' : rem.sentiment === 'Negative' ? '#dc2626' : '#d97706';
        behaviorTableRows += `<tr>
          <td style="padding:8px 12px;border:1px solid #e2e8f0;color:#334155;">${dateStr}</td>
          <td style="padding:8px 12px;border:1px solid #e2e8f0;color:#334155;">${rem.teachers?.full_name || '-'}</td>
          <td style="padding:8px 12px;border:1px solid #e2e8f0;color:#475569;">${rem.teachers?.subject || '-'}</td>
          <td style="padding:8px 12px;border:1px solid #e2e8f0;"><span style="color:${typeColor};font-weight:600;">${rem.sentiment || 'Neutral'}</span></td>
          <td style="padding:8px 12px;border:1px solid #e2e8f0;color:#475569;font-size:11px;">${rem.remark_text || '-'}</td>
        </tr>`;
      });

      // 8) Generate AI Summary
      let aiYearSummary = '';
      try {
        const aiPrompt = `You are Exply AI, the chief academic analyst for ${schoolName}.
Generate a professional, comprehensive 2-paragraph academic year summary for student: ${studentData.full_name}, Class: ${className}.

Academic Data:
- Overall Percentage: ${grandPct}%
- Subjects: ${subjects.map(s => {
          const d = subjectsMap[s];
          let t = 0, m = 0;
          Object.values(d).forEach(v => { t += v.obtained; m += v.max; });
          return `${s}: ${m > 0 ? ((t/m)*100).toFixed(1) : 0}%`;
        }).join(', ')}
- Online Tests Taken: ${(testAttempts || []).length}
- Behavioral Remarks: ${(remarks || []).filter(r => r.remark_type === 'Positive').length} positive, ${(remarks || []).filter(r => r.remark_type === 'Negative').length} negative

Paragraph 1: Overall academic performance analysis, strengths.
Paragraph 2: Areas for improvement, study recommendations.

Keep it under 120 words. Output ONLY the paragraphs, no greetings.`;

        const aiRes = await fetch(GROQ_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json", "Authorization": `Bearer ${GROQ_API_KEY}` },
          body: JSON.stringify({ model: "llama-3.3-70b-versatile", messages: [{ role: "user", content: aiPrompt }], temperature: 0.5, max_tokens: 300 })
        });
        if (aiRes.ok) {
          const aiData = await aiRes.json();
          aiYearSummary = aiData.choices[0].message.content.trim();
        }
      } catch (e) {
        aiYearSummary = 'AI Summary unavailable at this time.';
      }

      // 9) BUILD THE MASSIVE PDF HTML
      const currentDate = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

      const html = `<!DOCTYPE html>
<html>
<head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style>
    @page { margin: 40px; size: A4; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; color: #0f172a; background: #fff; }
    .page { width: 100%; position: relative; }
    
    /* Dynamic breaking fixes */
    .page.cover { min-height: calc(100vh - 80px); page-break-after: always; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; }
    .page.thankyou { min-height: calc(100vh - 80px); page-break-before: always; page-break-after: always; display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; }
    .section-container { page-break-inside: avoid; margin-bottom: 40px; }

    /* Page 1: Cover */
    .cover { background: linear-gradient(135deg, #1e1b4b 0%, #312e81 40%, #4338ca 100%); color: #fff; border-radius: 16px; padding: 40px; }
    .cover-badge { background: rgba(255,255,255,0.15); border: 1px solid rgba(255,255,255,0.25); border-radius: 30px; padding: 8px 24px; font-size: 11px; letter-spacing: 3px; text-transform: uppercase; margin-bottom: 40px; }
    .cover h1 { font-size: 38px; font-weight: 300; letter-spacing: -1px; margin-bottom: 8px; }
    .cover h2 { font-size: 16px; font-weight: 400; color: rgba(255,255,255,0.7); margin-bottom: 50px; }
    .cover-info { background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.12); border-radius: 16px; padding: 28px 36px; text-align: left; width: 80%; max-width: 400px; }
    .cover-info-row { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid rgba(255,255,255,0.08); }
    .cover-info-row:last-child { border-bottom: none; }
    .cover-info-label { font-size: 10px; text-transform: uppercase; letter-spacing: 2px; color: rgba(255,255,255,0.5); }
    .cover-info-value { font-size: 14px; font-weight: 600; color: #fff; }
    .cover-welcome { margin-top: 48px; max-width: 420px; font-size: 12px; line-height: 1.8; color: rgba(255,255,255,0.65); }
    .cover-footer { position: absolute; bottom: 40px; font-size: 9px; color: rgba(255,255,255,0.35); letter-spacing: 2px; text-transform: uppercase; }

    /* Tables */
    .section-title { font-size: 10px; text-transform: uppercase; letter-spacing: 3px; color: #4338ca; font-weight: 700; margin-bottom: 20px; padding-bottom: 8px; border-bottom: 2px solid #e0e7ff; }
    table { width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 32px; }
    thead th { background: #4338ca; color: #fff; padding: 10px 12px; text-align: center; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 1px; border: 1px solid #3730a3; }
    thead th:first-child { text-align: left; }
    tbody tr:nth-child(even) { background: #fafbfc; }

    /* AI Box */
    .ai-box { background: linear-gradient(135deg, #f8fafc, #eef2ff); border: 1px solid #c7d2fe; border-radius: 12px; padding: 24px; margin-top: 24px; }
    .ai-box-title { font-size: 11px; text-transform: uppercase; letter-spacing: 2px; color: #4338ca; font-weight: 700; margin-bottom: 12px; }
    .ai-box-content { font-size: 11px; line-height: 1.8; color: #334155; }

    /* Thank You Page */
    .thankyou { background: linear-gradient(135deg, #1e1b4b 0%, #312e81 40%, #4338ca 100%); color: #fff; border-radius: 16px; padding: 40px; }
    .thankyou h1 { font-size: 42px; font-weight: 200; margin-bottom: 16px; letter-spacing: -1px; }
    .thankyou p { font-size: 14px; color: rgba(255,255,255,0.7); max-width: 400px; line-height: 1.8; }
    .thankyou-divider { width: 60px; height: 2px; background: rgba(255,255,255,0.3); margin: 32px 0; }
    .thankyou-footer { position: absolute; bottom: 40px; font-size: 9px; color: rgba(255,255,255,0.3); letter-spacing: 2px; }

    .page-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 32px; padding-bottom: 16px; border-bottom: 2px solid #e2e8f0; }
    .page-header-left { font-size: 18px; font-weight: 300; color: #1e293b; }
    .page-header-right { font-size: 10px; color: #94a3b8; text-transform: uppercase; letter-spacing: 2px; }
  </style>
</head>
<body>

  <!-- PAGE 1: COVER -->
  <div class="page cover">
    <div class="cover-badge">Official Document</div>
    <h1>Final Academic Report</h1>
    <h2>${schoolName} — Academic Year ${finalResult.academic_year}</h2>
    
    <div class="cover-info">
      <div class="cover-info-row"><span class="cover-info-label">Student Name</span><span class="cover-info-value">${studentData.full_name}</span></div>
      <div class="cover-info-row"><span class="cover-info-label">Roll Number</span><span class="cover-info-value">${rollNo}</span></div>
      <div class="cover-info-row"><span class="cover-info-label">Class & Division</span><span class="cover-info-value">${className}</span></div>
      <div class="cover-info-row"><span class="cover-info-label">Parent / Guardian</span><span class="cover-info-value">${parentName}</span></div>
      <div class="cover-info-row"><span class="cover-info-label">Contact</span><span class="cover-info-value">${parentPhone}</span></div>
    </div>

    <p class="cover-welcome">
      This document constitutes the official academic record of the student for the academic year ${finalResult.academic_year}. It consolidates performance across ${allTermNames.length} examination term(s), online assessments, and behavioral evaluations into a unified progress report.
    </p>
    <div class="cover-footer">Generated on ${currentDate} • Schoolo Ecosystem</div>
  </div>

  <div class="page">
    <div class="section-container">
      <div class="page-header">
        <span class="page-header-left">${studentData.full_name}</span>
        <span class="page-header-right">${schoolName}</span>
      </div>
      <div class="section-title">Consolidated Academic Performance</div>
      <table>
        <thead>
          <tr>
            <th style="text-align:left;">Subject</th>
            ${allTermNames.map(t => `<th>${t}</th>`).join('')}
            <th style="background:#312e81;">Total</th>
            <th style="background:#065f46;">%</th>
          </tr>
        </thead>
        <tbody>
          ${marksTableRows}
          <tr>${grandRow}</tr>
        </tbody>
      </table>
      <div class="ai-box">
        <div class="ai-box-title">✦ Exply AI — Academic Year Analysis</div>
        <div class="ai-box-content">${aiYearSummary.replace(/\n/g, '<br/>')}</div>
      </div>
    </div>

    <div class="section-container">
      <div class="section-title">Manual Academic Records</div>
      ${manualRecords.length > 0 ? `<table>
        <thead>
          <tr><th style="text-align:left;">Date</th><th>Title</th><th>Type</th><th>Score</th><th>Remarks</th><th>Teacher</th></tr>
        </thead>
        <tbody>${manualRecordsTableRows}</tbody>
      </table>` : '<p style="color:#94a3b8;font-size:13px;text-align:center;padding:40px 0;">No manual records recorded.</p>'}
    </div>

    <div class="section-container">
      <div class="section-title">Online Test Performance</div>
      ${(testAttempts || []).length > 0 ? `
      <table>
        <thead>
          <tr>
            <th style="text-align:left;">Test Name</th>
            <th>Topic / Subject</th>
            <th>Marks Obtained</th>
            <th>Mastery %</th>
          </tr>
        </thead>
        <tbody>${testTableRows}</tbody>
      </table>
      ` : '<p style="color:#94a3b8;font-size:13px;text-align:center;padding:40px 0;">No online test attempts recorded for this academic year.</p>'}

    <!-- Subject-wise Test Performance Summary -->
    ${(testAttempts || []).length > 0 ? (() => {
      const subjTestMap = {};
      (testAttempts || []).forEach(a => {
        const topic = a.tests?.topics?.topic_name || 'General';
        if (!subjTestMap[topic]) subjTestMap[topic] = { total: 0, count: 0 };
        subjTestMap[topic].total += (a.mastery_percentage || 0);
        subjTestMap[topic].count += 1;
      });
      let summaryRows = '';
      Object.entries(subjTestMap).forEach(([topic, d]) => {
        const avg = (d.total / d.count).toFixed(1);
        const isUp = avg >= 50;
        const trendColor = isUp ? '#059669' : '#dc2626';
        const graphPath = isUp 
          ? "M0,15 L10,12 L20,13 L30,4 L40,0" 
          : "M0,0 L10,5 L20,2 L30,12 L40,15";
          
        summaryRows += `<tr>
          <td style="padding:10px 12px;border:1px solid #e2e8f0;font-weight:600;color:#1e293b;">${topic}</td>
          <td style="padding:10px 12px;border:1px solid #e2e8f0;text-align:center;">${d.count}</td>
          <td style="padding:10px 12px;border:1px solid #e2e8f0;text-align:center;font-weight:700;color:${trendColor};">${avg}%</td>
          <td style="padding:10px 12px;border:1px solid #e2e8f0;text-align:center;vertical-align:middle;">
            <svg width="40" height="15" viewBox="0 0 40 15" style="display:inline-block;">
              <path d="${graphPath}" stroke="${trendColor}" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </td>
        </tr>`;
      });
      return `
        <div class="section-title" style="margin-top:20px;">Subject-wise Test Analysis</div>
        <table>
          <thead><tr><th style="text-align:left;">Subject / Topic</th><th>Tests</th><th>Avg Mastery</th><th>Trend</th></tr></thead>
          <tbody>${summaryRows}</tbody>
        </table>`;
    })() : ''}
    </div>

    <div class="section-container">
      <div class="section-title">360° Behavioral Tracking Records</div>
    ${(remarks || []).length > 0 ? `
    <table>
      <thead>
        <tr>
          <th style="text-align:left;">Date</th>
          <th>Teacher</th>
          <th>Subject</th>
          <th>Type</th>
          <th>Remark</th>
        </tr>
      </thead>
      <tbody>${behaviorTableRows}</tbody>
    </table>

    <div class="ai-box">
      <div class="ai-box-title">✦ Behavioral Summary</div>
      <div class="ai-box-content">
        Total Remarks: ${(remarks || []).length} &nbsp;|&nbsp;
        <span style="color:#059669;">Positive: ${(remarks || []).filter(r => r.sentiment === 'Positive').length}</span> &nbsp;|&nbsp;
        <span style="color:#dc2626;">Negative: ${(remarks || []).filter(r => r.sentiment === 'Negative').length}</span> &nbsp;|&nbsp;
        <span style="color:#d97706;">Neutral: ${(remarks || []).filter(r => r.sentiment !== 'Positive' && r.sentiment !== 'Negative').length}</span>
      </div>
    </div>
      </div>
    ` : '<p style="color:#94a3b8;font-size:13px;text-align:center;padding:40px 0;">No behavioral tracking records found for this academic year.</p>'}
    </div>
  </div>

  <!-- FINAL PAGE: THANK YOU -->
  <div class="page thankyou">
    <h1>Thank You</h1>
    <div class="thankyou-divider"></div>
    <p>
      We extend our sincere gratitude for your dedication throughout the academic year ${finalResult.academic_year}. 
      This report reflects the collaborative efforts of students, parents, and our esteemed faculty.
    </p>
    <p style="margin-top:20px;font-size:12px;color:rgba(255,255,255,0.5);">
      This document was generated and verified by the Schoolo Ecosystem.<br/>
      For queries, please contact the school administration.
    </p>
    <div class="thankyou-footer">Schoolo Ecosystem • ${currentDate}</div>
  </div>

</body>
</html>`;

      // Generate PDF
      const { base64 } = await Print.printToFileAsync({ html, base64: true });
      const cleanName = studentData.full_name.replace(/[^a-zA-Z0-9]/g, '_');
      const newUri = `${FileSystem.documentDirectory}${cleanName}_Final_Report_${finalResult.academic_year}.pdf`;
      await FileSystem.writeAsStringAsync(newUri, base64, { encoding: FileSystem.EncodingType.Base64 });

      // Mark download in DB
      const downloadMark = `Downloaded for ${currentUser.id}`;
      if (!(finalResult.notes || '').includes(downloadMark)) {
        await supabase.from('final_results').update({
          notes: `${finalResult.notes || ''} | ${downloadMark} on ${currentDate}`
        }).eq('id', finalResult.id);
      }

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(newUri);
      }
    } catch (error) {
      Alert.alert('Download Failed', error.message);
    }
    setIsFinalDownloading(false);
  };

  if (isLoading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={{color: theme.onSurfaceVariant, marginTop: 12}}>Compiling Results Data...</Text>
      </View>
    );
  }

  if (selectedTerm && matrix) {
    return (
      <View style={styles.container}>
        <Animated.ScrollView 
          entering={FadeIn} exiting={FadeOut}
          contentContainerStyle={[styles.scrollContent, { paddingTop: Math.max(insets.top, 16) + 70, paddingBottom: tabBarHeight + 20 }]}
          showsVerticalScrollIndicator={false}
        >
          <TouchableOpacity onPress={() => setSelectedTerm(null)} style={styles.backBtn}>
            <Feather name="arrow-left" size={18} color={theme.onSurfaceVariant} />
            <Text style={styles.backText}>Back to Results Overview</Text>
          </TouchableOpacity>

          <View style={styles.matrixContainer}>
            <View style={styles.matrixHeaderRowTop}>
              <View>
                <Text style={styles.termTitle}>{selectedTerm.term_name}</Text>
                <View style={styles.badgeRow}>
                  <Feather name="check-circle" size={12} color={theme.emerald} />
                  <Text style={styles.publishedBadge}>PUBLISHED</Text>
                </View>
              </View>
              <TouchableOpacity 
                style={[styles.downloadBtn, (isDownloading || isGeneratingAI) && { opacity: 0.7 }]} 
                onPress={handleDownloadPDF} 
                disabled={isDownloading || isGeneratingAI}
              >
                {isDownloading || isGeneratingAI ? <ActivityIndicator size="small" color="#fff" /> : <Feather name="download" size={16} color="#fff" />}
              </TouchableOpacity>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.matrixScroll}>
              <View>
                <View style={styles.matrixHeaderRow}>
                  <View style={[styles.matrixHeaderCell, { width: 120, alignItems: 'flex-start' }]}>
                    <Text style={styles.matrixHeaderText}>SUBJECT</Text>
                  </View>
                  {matrix.fields.map(f => (
                    <View key={f} style={styles.matrixHeaderCell}>
                      <Text style={styles.matrixHeaderText}>{f}</Text>
                    </View>
                  ))}
                  <View style={[styles.matrixHeaderCell, { backgroundColor: 'rgba(99, 102, 241, 0.1)' }]}>
                    <Text style={[styles.matrixHeaderText, { color: theme.primary }]}>TOTAL</Text>
                  </View>
                  <View style={[styles.matrixHeaderCell, { backgroundColor: 'rgba(16, 185, 129, 0.1)' }]}>
                    <Text style={[styles.matrixHeaderText, { color: theme.emerald }]}>%</Text>
                  </View>
                </View>

                {matrix.subjects.map(s => (
                  <View key={s.subject} style={styles.matrixRow}>
                    <View style={[styles.matrixCell, { width: 120, alignItems: 'flex-start' }]}>
                      <Text style={styles.cellSubject}>{s.subject}</Text>
                    </View>
                    {matrix.fields.map(f => {
                      const marks = s.fields[f];
                      return (
                        <View key={f} style={styles.matrixCell}>
                          <Text style={styles.cellScore}>{marks ? `${marks.obtained}/${marks.max}` : '-'}</Text>
                        </View>
                      );
                    })}
                    <View style={[styles.matrixCell, { backgroundColor: 'rgba(99, 102, 241, 0.05)' }]}>
                      <Text style={styles.cellTotal}>{s.totalObtained}/{s.totalMax}</Text>
                    </View>
                    <View style={[styles.matrixCell, { backgroundColor: 'rgba(16, 185, 129, 0.05)' }]}>
                      <Text style={styles.cellPercentage}>{s.percentage}%</Text>
                    </View>
                  </View>
                ))}
              </View>
            </ScrollView>

            {/* Fixed Overall Summary */}
            <View style={{ flexDirection: 'row', marginTop: 12, backgroundColor: 'rgba(255,255,255,0.02)', borderRadius: 12, borderWidth: 1, borderColor: theme.border, overflow: 'hidden' }}>
              <View style={{ flex: 1, padding: 14, justifyContent: 'center' }}>
                <Text style={{ fontSize: 12, fontWeight: 'bold', color: theme.primary, letterSpacing: 1 }}>OVERALL AGGREGATE</Text>
              </View>
              <View style={{ padding: 14, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(99, 102, 241, 0.1)', borderLeftWidth: 1, borderColor: theme.border }}>
                <Text style={[styles.cellTotal, { fontSize: 13 }]}>{matrix.overallObtained}/{matrix.overallMax}</Text>
              </View>
              <View style={{ padding: 14, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(16, 185, 129, 0.1)', borderLeftWidth: 1, borderColor: theme.border }}>
                <Text style={[styles.cellPercentage, { fontSize: 13 }]}>{matrix.overallPercentage}%</Text>
              </View>
            </View>

            <View style={styles.aiBox}>
              <View style={styles.aiHeader}>
                <Feather name="cpu" size={16} color={theme.primary} />
                <Text style={styles.aiTitle}>AI PERFORMANCE SYNTHESIS</Text>
              </View>
              {isGeneratingAI ? (
                <View style={styles.aiLoaderBox}>
                  <ActivityIndicator size="small" color={theme.primary} />
                  <Text style={styles.aiLoaderText}>Analyzing term data...</Text>
                </View>
              ) : (
                <Text style={styles.aiContent}>{aiSummary}</Text>
              )}
            </View>
          </View>
        </Animated.ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <Animated.ScrollView 
        entering={FadeIn} exiting={FadeOut}
        contentContainerStyle={[styles.scrollContent, { paddingTop: Math.max(insets.top, 16) + 70, paddingBottom: tabBarHeight + 20 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerBlock}>
          <Text style={styles.pageTitle}>Academic Results</Text>
          <Text style={styles.pageSubtitle}>Access published terminal examination results, AI insights, and download official report cards.</Text>
        </View>

        {terms.length === 0 && !finalResult ? (
          <View style={styles.emptyState}>
            <Feather name="file-text" size={48} color={theme.onSurfaceVariant} style={{ marginBottom: 12, opacity: 0.5 }} />
            <Text style={styles.emptyTitle}>No Results Published</Text>
            <Text style={styles.emptyDesc}>The Head Master has not published any terminal results for your class at this time.</Text>
          </View>
        ) : (
          <>
            {/* Final Academic Result Card */}
            {finalResult && (
              <Animated.View entering={FadeInUp.delay(50)} style={{
                backgroundColor: '#0a0a0a',
                borderWidth: 1.5,
                borderColor: 'rgba(16, 185, 129, 0.4)',
                borderRadius: 24,
                overflow: 'hidden',
                marginBottom: 24
              }}>
                <View style={{
                  backgroundColor: 'rgba(16, 185, 129, 0.08)',
                  padding: 24,
                  borderBottomWidth: 1,
                  borderBottomColor: 'rgba(16, 185, 129, 0.15)'
                }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 }}>
                    <MaterialIcons name="verified" size={24} color="#34d399" />
                    <Text style={{ color: '#34d399', fontSize: 20, fontWeight: '600' }}>Final Academic Result</Text>
                  </View>
                  <Text style={{ color: theme.onSurfaceVariant, fontSize: 12, lineHeight: 18 }}>
                    Academic Year {finalResult.academic_year} • {(finalResult.term_names || []).length} Terms Consolidated
                  </Text>
                </View>

                <View style={{ padding: 24 }}>
                  <View style={{
                    backgroundColor: 'rgba(251, 191, 36, 0.06)',
                    borderWidth: 1,
                    borderColor: 'rgba(251, 191, 36, 0.2)',
                    borderRadius: 12,
                    padding: 16,
                    marginBottom: 20
                  }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                      <MaterialIcons name="info-outline" size={16} color="#fbbf24" />
                      <Text style={{ color: '#fbbf24', fontSize: 11, fontWeight: '700', letterSpacing: 1 }}>IMPORTANT NOTICE</Text>
                    </View>
                    <Text style={{ color: '#d4d4d8', fontSize: 11, lineHeight: 18 }}>
                      By downloading this report, it will be marked as downloaded in our records. After the school clears academic data from the cloud, you will not be able to re-download or view your data. Download from your own portal or from your parent's portal.
                    </Text>
                  </View>

                  <TouchableOpacity
                    style={{
                      backgroundColor: '#059669',
                      paddingVertical: 16,
                      borderRadius: 14,
                      alignItems: 'center',
                      flexDirection: 'row',
                      justifyContent: 'center',
                      gap: 10,
                      shadowColor: '#059669',
                      shadowOpacity: 0.4,
                      shadowRadius: 12,
                      shadowOffset: { width: 0, height: 4 }
                    }}
                    onPress={handleFinalResultDownload}
                    disabled={isFinalDownloading}
                    activeOpacity={0.8}
                  >
                    {isFinalDownloading ? (
                      <>
                        <ActivityIndicator size="small" color="#fff" />
                        <Text style={{ color: '#fff', fontSize: 15, fontWeight: '600' }}>Generating Report Card...</Text>
                      </>
                    ) : (
                      <>
                        <Feather name="download" size={18} color="#fff" />
                        <Text style={{ color: '#fff', fontSize: 15, fontWeight: '700' }}>Download Final Report Card PDF</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              </Animated.View>
            )}

            {/* Existing Term Cards */}
            <View style={styles.termsGrid}>
              {terms.map((term, index) => {
                const pct = parseFloat(getTermAggregate(term.term_name));
                let themeColors = { border: 'rgba(16, 185, 129, 0.3)', bg: 'rgba(16, 185, 129, 0.05)', text: theme.emerald };
                if (pct < 50) themeColors = { border: 'rgba(251, 113, 133, 0.3)', bg: 'rgba(251, 113, 133, 0.05)', text: theme.rose };
                else if (pct < 75) themeColors = { border: 'rgba(245, 158, 11, 0.3)', bg: 'rgba(245, 158, 11, 0.05)', text: theme.amber };

                return (
                  <Animated.View entering={FadeInUp.delay(index * 100)} key={term.id}>
                    <TouchableOpacity 
                      style={[styles.termCard, { borderColor: themeColors.border }]} 
                      onPress={() => openTermDetails(term)}
                    >
                      <View style={styles.termCardIconWrap}>
                        <Feather name="arrow-right" size={20} color={theme.onSurfaceVariant} />
                      </View>
                      <Text style={styles.termCardTitle}>{term.term_name}</Text>
                      
                      <View style={[styles.aggregateBlock, { backgroundColor: themeColors.bg, borderColor: themeColors.border }]}>
                        <Text style={styles.aggregateLabel}>AGGREGATE</Text>
                        <Text style={[styles.aggregateValue, { color: themeColors.text }]}>{pct}%</Text>
                      </View>
                    </TouchableOpacity>
                  </Animated.View>
                );
              })}
            </View>
          </>
        )}
      </Animated.ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  scrollContent: { paddingHorizontal: 20 },
  headerBlock: { marginBottom: 30, backgroundColor: '#0a0a0a', padding: 24, borderRadius: 24, borderWidth: 1, borderColor: theme.border },
  pageTitle: { fontSize: 28, fontWeight: '300', color: '#fff', marginBottom: 8 },
  pageSubtitle: { fontSize: 13, color: theme.onSurfaceVariant, lineHeight: 20 },
  
  emptyState: { alignItems: 'center', justifyContent: 'center', paddingVertical: 50, backgroundColor: '#0a0a0a', borderRadius: 24, borderWidth: 1, borderColor: theme.border },
  emptyTitle: { color: '#fff', fontSize: 16, fontWeight: '600', marginBottom: 6 },
  emptyDesc: { color: theme.onSurfaceVariant, fontSize: 13, textAlign: 'center', paddingHorizontal: 40 },

  termsGrid: { gap: 16 },
  termCard: { backgroundColor: '#0a0a0a', borderWidth: 1, borderRadius: 24, padding: 24, position: 'relative', overflow: 'hidden' },
  termCardIconWrap: { position: 'absolute', top: 24, right: 24, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.05)', justifyContent: 'center', alignItems: 'center' },
  termCardTitle: { fontSize: 20, fontWeight: '500', color: '#fff', marginBottom: 24, paddingRight: 50 },
  aggregateBlock: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 16, borderRadius: 12, borderWidth: 1 },
  aggregateLabel: { fontSize: 10, fontWeight: 'bold', letterSpacing: 1, color: theme.onSurfaceVariant },
  aggregateValue: { fontSize: 24, fontWeight: '300' },

  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 20, paddingVertical: 10 },
  backText: { color: theme.onSurfaceVariant, fontSize: 14, fontWeight: '500' },

  matrixContainer: { backgroundColor: '#0a0a0a', borderRadius: 24, borderWidth: 1, borderColor: theme.border, padding: 20, overflow: 'hidden' },
  matrixHeaderRowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 20 },
  termTitle: { fontSize: 22, fontWeight: '300', color: '#fff', marginBottom: 6 },
  badgeRow: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(16, 185, 129, 0.1)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20, alignSelf: 'flex-start', borderWidth: 1, borderColor: 'rgba(16, 185, 129, 0.2)' },
  publishedBadge: { color: theme.emerald, fontSize: 9, fontWeight: 'bold', letterSpacing: 1 },
  downloadBtn: { backgroundColor: theme.primary, width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center', shadowColor: theme.primary, shadowOpacity: 0.3, shadowRadius: 10, shadowOffset: { width: 0, height: 4 } },

  matrixScroll: { borderTopWidth: 1, borderColor: theme.border, paddingTop: 10 },
  matrixHeaderRow: { flexDirection: 'row', borderBottomWidth: 1, borderColor: theme.border },
  matrixHeaderCell: { width: 80, padding: 12, justifyContent: 'center', alignItems: 'center' },
  matrixHeaderText: { fontSize: 10, fontWeight: 'bold', color: theme.onSurfaceVariant, letterSpacing: 1 },
  
  matrixRow: { flexDirection: 'row', borderBottomWidth: 1, borderColor: theme.border },
  matrixCell: { width: 80, padding: 14, justifyContent: 'center', alignItems: 'center' },
  cellSubject: { fontSize: 12, fontWeight: '600', color: '#fff' },
  cellScore: { fontSize: 11, color: theme.onSurfaceVariant, fontFamily: 'Courier' },
  cellTotal: { fontSize: 11, fontWeight: 'bold', color: theme.primary, fontFamily: 'Courier' },
  cellPercentage: { fontSize: 11, fontWeight: 'bold', color: theme.emerald, fontFamily: 'Courier' },

  aiBox: { marginTop: 24, backgroundColor: 'rgba(99, 102, 241, 0.05)', borderWidth: 1, borderColor: 'rgba(99, 102, 241, 0.2)', borderRadius: 16, padding: 20 },
  aiHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  aiTitle: { color: theme.primary, fontSize: 11, fontWeight: 'bold', letterSpacing: 1 },
  aiContent: { color: '#cbd5e1', fontSize: 13, lineHeight: 22 },
  aiLoaderBox: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  aiLoaderText: { color: theme.primary, fontSize: 13 }
});
