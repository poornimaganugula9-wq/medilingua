

import React, { useState, useCallback } from 'react';
import { GoogleGenAI } from "@google/genai";
import type { Chat } from "@google.ai/generativelanguage";
import { analyzePrescription, translateText, findHospitals, getPersonalizedSuggestions } from './services/geminiService';
import type { AnalysisResult, UserProfile, Hospital, Alarm, Medication, ChatMessage, SubscriptionTier, Doctor } from './types';
import { CameraIcon, BellIcon, HeartIcon, LanguageIcon, XMarkIcon, StarIcon, CheckCircleIcon, ChatBubbleIcon, ArrowLeftIcon, SpeakerIcon, SpeakerOffIcon, MicrophoneIcon, VideoCameraIcon, PhoneIcon, UserGroupIcon, ClipboardIcon, MicrophoneSlashIcon, VideoCameraSlashIcon, ZoomIcon } from './components/icons';

declare const Tesseract: any;

declare global {
    interface Window {
        SpeechRecognition: any;
        webkitSpeechRecognition: any;
    }
}

// --- NEW VOICE UTILITY ---
// This new implementation pre-loads voices to make the text-to-speech feature more reliable,
// especially on browsers that load voice packs asynchronously.

let synth: SpeechSynthesis;
let voices: SpeechSynthesisVoice[] = [];

const populateVoiceList = () => {
  if (typeof speechSynthesis === 'undefined') {
    return;
  }
  voices = synth.getVoices();
};

// Initialize synthesis engine and load voices once.
if (typeof speechSynthesis !== 'undefined') {
    synth = window.speechSynthesis;
    populateVoiceList();
    if (synth.onvoiceschanged !== undefined) {
        synth.onvoiceschanged = populateVoiceList;
    }
}

const languageToCodeMap: { [key: string]: string } = {
    'English': 'en-US',
    'Spanish': 'es-ES',
    'French': 'fr-FR',
    'Hindi': 'hi-IN',
    'Mandarin': 'zh-CN',
    'Telugu': 'te-IN',
};

const speakText = (text: string, language: string) => {
    if (!synth || !text) {
        alert("Sorry, your browser does not support text-to-speech or there is no text to read.");
        return;
    }

    if (synth.speaking) {
        synth.cancel();
    }
    
    const utterance = new SpeechSynthesisUtterance(text);
    const langCode = languageToCodeMap[language] || 'en-US';
    utterance.lang = langCode;

    // Find the best available voice from the pre-populated list.
    let selectedVoice = voices.find(v => v.lang === langCode); // 1. Try for an exact match (e.g., 'te-IN')
    
    if (!selectedVoice) {
        const langPrefix = langCode.split('-')[0];
        selectedVoice = voices.find(v => v.lang.startsWith(langPrefix)); // 2. Fallback to a partial match (e.g., 'te')
    }
    
    if (selectedVoice) {
        utterance.voice = selectedVoice;
    } else {
        console.warn(`No specific voice found for language code: ${langCode}. Using browser default.`);
    }

    synth.speak(utterance);
};


// SPINNER COMPONENT
const Spinner = () => (
    <div className="flex justify-center items-center h-full">
        <div className="animate-spin rounded-full h-16 w-16 border-t-4 border-b-4 border-secondary"></div>
    </div>
);

const ButtonSpinner = () => (
    <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
    </svg>
);

// HEADER COMPONENT
const Header = ({ onNavigate, setLanguage, currentLanguage, currentPage }: { onNavigate: (page: string) => void; setLanguage: (lang: string) => void; currentLanguage: string; currentPage: string; }) => {
    const languages = ['English', 'Spanish', 'French', 'Hindi', 'Mandarin', 'Telugu'];
    return (
        <header className="bg-primary text-white p-4 shadow-md sticky top-0 z-50">
            <div className="container mx-auto flex justify-between items-center">
                 <div className="flex items-center gap-2 sm:gap-4">
                    {currentPage !== 'dashboard' && (
                        <button onClick={() => onNavigate('dashboard')} className="p-2 rounded-full hover:bg-white/20 transition-colors">
                            <ArrowLeftIcon className="w-6 h-6"/>
                        </button>
                    )}
                    <h1 className="text-xl sm:text-2xl font-bold cursor-pointer" onClick={() => onNavigate('dashboard')}>
                        MediLingua
                    </h1>
                </div>
                <div className="flex items-center space-x-2 sm:space-x-4">
                    <div className="relative">
                        <LanguageIcon className="w-5 h-5 text-white absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <select
                            value={currentLanguage}
                            onChange={(e) => setLanguage(e.target.value)}
                            className="bg-white/20 text-white rounded-full pl-10 pr-4 py-2 text-sm appearance-none focus:outline-none focus:ring-2 focus:ring-secondary cursor-pointer"
                        >
                            {languages.map(lang => <option key={lang} value={lang} className="text-dark">{lang}</option>)}
                        </select>
                    </div>
                    <button onClick={() => onNavigate('profile')} className="hover:text-secondary transition-colors text-sm sm:text-base">Profile</button>
                </div>
            </div>
        </header>
    );
};

// DASHBOARD COMPONENT
const Dashboard = ({ onNavigate, userProfile }: { onNavigate: (page: string) => void, userProfile: UserProfile }) => (
    <div className="p-6">
        <h2 className="text-3xl font-bold text-dark mb-4">Welcome, {userProfile.name || 'User'}!</h2>
        <p className="text-gray-600 mb-8">Your personal health assistant. What would you like to do today?</p>
        
        {/* Main Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {/* Free Features */}
            <div onClick={() => onNavigate('scan')} className="bg-white p-6 rounded-xl shadow-lg hover:shadow-2xl hover:-translate-y-1 transition-all duration-300 cursor-pointer flex flex-col items-center text-center">
                <CameraIcon className="w-16 h-16 text-secondary mb-4" />
                <h3 className="text-xl font-semibold text-dark">Scan Prescription</h3>
                <p className="text-gray-500 mt-2">Upload an image of your prescription or report to get a clear, digital summary.</p>
            </div>
            <div onClick={() => onNavigate('alarms')} className="bg-white p-6 rounded-xl shadow-lg hover:shadow-2xl hover:-translate-y-1 transition-all duration-300 cursor-pointer flex flex-col items-center text-center">
                <BellIcon className="w-16 h-16 text-accent mb-4" />
                <h3 className="text-xl font-semibold text-dark">Medication Alarms</h3>
                <p className="text-gray-500 mt-2">Set and manage reminders to never miss a dose of your medication.</p>
            </div>
            <div onClick={() => onNavigate('doctorChat')} className="bg-white p-6 rounded-xl shadow-lg hover:shadow-2xl hover:-translate-y-1 transition-all duration-300 cursor-pointer flex flex-col items-center text-center">
                <ChatBubbleIcon className="w-16 h-16 text-secondary mb-4" />
                <h3 className="text-xl font-semibold text-dark">Chat with AI Assistant</h3>
                <p className="text-gray-500 mt-2">Ask health-related questions to our AI assistant, Dr. Eva, anytime.</p>
            </div>
            <div onClick={() => onNavigate('hospitals')} className="bg-white p-6 rounded-xl shadow-lg hover:shadow-2xl hover:-translate-y-1 transition-all duration-300 cursor-pointer flex flex-col items-center text-center">
                <HeartIcon className="w-16 h-16 text-primary mb-4" />
                <h3 className="text-xl font-semibold text-dark">Find Hospitals</h3>
                <p className="text-gray-500 mt-2">Locate nearby hospitals to schedule appointments.</p>
            </div>
            <div onClick={() => onNavigate('emergency')} className="bg-white p-6 rounded-xl shadow-lg hover:shadow-2xl hover:-translate-y-1 transition-all duration-300 cursor-pointer flex flex-col items-center text-center bg-red-50 hover:bg-red-100">
                <HeartIcon className="w-16 h-16 text-red-500 mb-4" />
                <h3 className="text-xl font-semibold text-red-700">Emergency Alert</h3>
                <p className="text-gray-500 mt-2">Send a simulated alert to nearby users with your blood type.</p>
            </div>

            {/* Premium / Upsell Card */}
            {userProfile.subscriptionTier === 'Free' && (
                 <div onClick={() => onNavigate('subscriptions')} className="bg-gradient-to-br from-yellow-400 to-orange-500 text-white p-6 rounded-xl shadow-lg hover:shadow-2xl hover:-translate-y-1 transition-all duration-300 cursor-pointer flex flex-col items-center text-center">
                    <StarIcon className="w-16 h-16 mb-4" />
                    <h3 className="text-xl font-semibold">Go Premium</h3>
                    <p className="mt-2">Unlock video calls, live chats, and personalized plans!</p>
                </div>
            )}
        </div>

        {/* Premium Features Section */}
        {userProfile.subscriptionTier !== 'Free' && (
            <div className="mt-12">
                <h3 className="text-2xl font-bold text-dark mb-4 border-b-2 border-primary pb-2">Your Premium Features</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-6">
                     {(userProfile.subscriptionTier === 'Standard' || userProfile.subscriptionTier === 'Premium') && (
                        <div onClick={() => onNavigate('hospitals')} className="bg-white p-6 rounded-xl shadow-lg hover:shadow-2xl hover:-translate-y-1 transition-all duration-300 cursor-pointer flex flex-col items-center text-center border-2 border-accent">
                            <VideoCameraIcon className="w-16 h-16 text-accent mb-4" />
                            <h3 className="text-xl font-semibold text-dark">Schedule Appointment</h3>
                            <p className="text-gray-500 mt-2">Book a video, phone, or chat consultation.</p>
                        </div>
                    )}
                    {userProfile.subscriptionTier === 'Premium' && (
                        <div onClick={() => onNavigate('doctorSelection')} className="bg-white p-6 rounded-xl shadow-lg hover:shadow-2xl hover:-translate-y-1 transition-all duration-300 cursor-pointer flex flex-col items-center text-center border-2 border-secondary">
                            <UserGroupIcon className="w-16 h-16 text-secondary mb-4" />
                            <h3 className="text-xl font-semibold text-dark">Live Chat with Doctor</h3>
                            <p className="text-gray-500 mt-2">Connect with a specialist via live AI-powered chat.</p>
                        </div>
                    )}
                     {(userProfile.subscriptionTier === 'Standard' || userProfile.subscriptionTier === 'Premium') && (
                         <div onClick={() => onNavigate('personalizedSuggestions')} className="bg-white p-6 rounded-xl shadow-lg hover:shadow-2xl hover:-translate-y-1 transition-all duration-300 cursor-pointer flex flex-col items-center text-center border-2 border-primary">
                            <ClipboardIcon className="w-16 h-16 text-primary mb-4" />
                            <h3 className="text-xl font-semibold text-dark">Personalized Plan</h3>
                            <p className="text-gray-500 mt-2">Get AI-powered suggestions for your health goals.</p>
                        </div>
                    )}
                </div>
            </div>
        )}
    </div>
);

// SCAN PAGE COMPONENT
const ScanPage = ({ onAnalysisComplete, onNavigate }: { onAnalysisComplete: (result: AnalysisResult | null, error: string) => void, onNavigate: (page: string) => void }) => {
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');
    const [file, setFile] = useState<File | null>(null);
    const [preview, setPreview] = useState<string | null>(null);
    const [status, setStatus] = useState('');

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            const selectedFile = e.target.files[0];
            setFile(selectedFile);
            setPreview(URL.createObjectURL(selectedFile));
            setError('');
        }
    };

    const handleAnalysis = async () => {
        if (!file) {
            setError('Please select an image file first.');
            return;
        }
        setIsLoading(true);
        setError('');
        
        try {
            // Step 1: Perform OCR
            setStatus('Extracting text from image...');
            const { data: { text: ocrText } } = await Tesseract.recognize(file, 'eng');
            
            if (!ocrText || ocrText.trim().length < 5) {
                 throw new Error("Could not extract readable text from the image. Please try a clearer picture.");
            }

            // Step 2: Read file as base64 and call Gemini
            setStatus('Analyzing document with AI...');
            const reader = new FileReader();
            reader.readAsDataURL(file);
            reader.onloadend = async () => {
                try {
                    const base64data = (reader.result as string).split(',')[1];
                    const result = await analyzePrescription(base64data, file.type, ocrText);
                    onAnalysisComplete(result, '');
                    onNavigate('result');
                } catch (err: any) {
                    const errorMessage = err.message || 'An unknown error occurred during AI analysis.';
                    onAnalysisComplete(null, errorMessage);
                    setError(errorMessage);
                    setIsLoading(false);
                }
            };
            reader.onerror = () => {
                setError("Failed to read the image file.");
                setIsLoading(false);
            }
        } catch (err: any) {
            const errorMessage = err.message || 'An unknown error occurred during text extraction.';
            onAnalysisComplete(null, errorMessage);
            setError(errorMessage);
            setIsLoading(false);
        }
    };

    return (
        <div className="p-6 max-w-2xl mx-auto">
            <h2 className="text-3xl font-bold text-dark mb-4 text-center">Scan Your Document</h2>
            <p className="text-gray-600 mb-6 text-center">Upload a clear photo of your handwritten prescription or medical report.</p>
            
            <div className="bg-white p-8 rounded-xl shadow-lg text-center">
                <input type="file" id="file-upload" className="hidden" accept="image/*" onChange={handleFileChange} />
                <label htmlFor="file-upload" className="w-full h-48 border-2 border-dashed border-gray-300 rounded-lg flex flex-col justify-center items-center cursor-pointer hover:border-secondary hover:bg-gray-50 transition-colors">
                    {preview ? (
                        <img src={preview} alt="Preview" className="max-h-full max-w-full object-contain rounded-md" />
                    ) : (
                        <>
                            <CameraIcon className="w-12 h-12 text-gray-400" />
                            <span className="mt-2 text-sm font-medium text-gray-600">Click to upload image</span>
                        </>
                    )}
                </label>
                
                {error && <p className="text-red-500 mt-4">{error}</p>}
                
                <button onClick={handleAnalysis} disabled={isLoading || !file} className="mt-6 w-full bg-primary text-white py-3 rounded-lg font-semibold hover:bg-secondary transition-all duration-300 disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center justify-center min-h-[48px]">
                    {isLoading ? (
                        <>
                            <ButtonSpinner />
                            <span className="ml-2">{status}</span>
                        </>
                    ) : 'Analyze Document'}
                </button>
            </div>
        </div>
    );
};

// RESULT PAGE COMPONENT
const ResultPage = ({ result, onSetAlarm, language }: { result: AnalysisResult; onSetAlarm: (med: Medication, allMeds: Medication[]) => void; language: string; }) => {
    const [translatedResult, setTranslatedResult] = useState<AnalysisResult | null>(result);
    const [isLoading, setIsLoading] = useState(false);

    const handleTranslation = useCallback(async () => {
        if (language.toLowerCase() === 'english') {
            setTranslatedResult(result);
            return;
        }
        setIsLoading(true);
        try {
            const translation = await translateText(result, language);
            setTranslatedResult(translation);
        } catch (error) {
            console.error(error);
            setTranslatedResult(result); // Fallback to original
        } finally {
            setIsLoading(false);
        }
    }, [result, language]);

    React.useEffect(() => {
        handleTranslation();
    }, [handleTranslation]);
    
    if (isLoading) return <div className="p-6"><Spinner /></div>
    if (!translatedResult) return <div className="p-6 text-center text-red-500">No analysis result available.</div>;

    return (
        <div className="p-6 max-w-4xl mx-auto">
            <h2 className="text-3xl font-bold text-dark mb-6">Analysis Results</h2>

            <div className="bg-white p-6 rounded-xl shadow-lg mb-6">
                <div className="flex justify-between items-center mb-2">
                    <h3 className="text-xl font-semibold text-primary">Summary</h3>
                    <button onClick={() => speakText(translatedResult.summary, language)} className="p-2 rounded-full hover:bg-gray-200 transition-colors"><SpeakerIcon className="w-5 h-5 text-gray-600"/></button>
                </div>
                <p className="text-gray-700">{translatedResult.summary}</p>
            </div>

            <div className="bg-white p-6 rounded-xl shadow-lg mb-6">
                 <div className="flex justify-between items-center mb-2">
                    <h3 className="text-xl font-semibold text-primary">Condition</h3>
                    <button onClick={() => speakText(translatedResult.condition, language)} className="p-2 rounded-full hover:bg-gray-200 transition-colors"><SpeakerIcon className="w-5 h-5 text-gray-600"/></button>
                </div>
                <p className="text-gray-700 font-medium">{translatedResult.condition}</p>
            </div>

            <div className="bg-white p-6 rounded-xl shadow-lg mb-6">
                <h3 className="text-xl font-semibold text-primary mb-4">Medications</h3>
                <div className="space-y-4">
                    {translatedResult.medications.map((med, index) => (
                        <div key={index} className="flex flex-col sm:flex-row justify-between items-start sm:items-center p-4 border rounded-lg bg-light">
                            <div>
                                <p className="font-bold text-lg text-dark">{med.name}</p>
                                <p className="text-gray-600">Dosage: {med.dosage}</p>
                                <p className="text-gray-600">Frequency: {med.frequency}</p>
                            </div>
                            <button onClick={() => onSetAlarm(med, translatedResult.medications)} className="mt-2 sm:mt-0 bg-secondary text-white px-4 py-2 rounded-lg hover:bg-primary transition-colors flex items-center text-sm">
                                <BellIcon className="w-4 h-4 mr-2" /> Set Reminder
                            </button>
                        </div>
                    ))}
                </div>
            </div>

            <div className="bg-white p-6 rounded-xl shadow-lg">
                <h3 className="text-xl font-semibold text-primary mb-2">Health Tips</h3>
                <ul className="list-disc list-inside space-y-2 text-gray-700">
                    {translatedResult.tips.map((tip, index) => (
                        <li key={index} className="flex justify-between items-center gap-2">
                           <span>{tip}</span>
                           <button onClick={() => speakText(tip, language)} className="p-2 rounded-full hover:bg-gray-200 transition-colors flex-shrink-0"><SpeakerIcon className="w-5 h-5 text-gray-600"/></button>
                        </li>
                    ))}
                </ul>
            </div>
        </div>
    );
};

// PROFILE PAGE
const ProfilePage = ({ userProfile, setUserProfile, onNavigate }: { userProfile: UserProfile; setUserProfile: (profile: UserProfile) => void, onNavigate: (page: string) => void }) => {
    const [name, setName] = useState(userProfile.name);
    const [mobileNumber, setMobileNumber] = useState(userProfile.mobileNumber || '');
    const [bloodType, setBloodType] = useState(userProfile.bloodType);
    const [location, setLocation] = useState(userProfile.location || '');
    const bloodTypes = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

    const handleSave = () => {
        setUserProfile({ ...userProfile, name, mobileNumber, bloodType, location });
        alert('Profile saved!');
    };

    return (
        <div className="p-6 max-w-lg mx-auto">
            <h2 className="text-3xl font-bold text-dark mb-6">Your Profile</h2>
            <div className="bg-white p-6 rounded-xl shadow-lg space-y-4">
                <div>
                    <label className="block text-gray-700 font-semibold mb-1">Name</label>
                    <input type="text" value={name} onChange={e => setName(e.target.value)} className="w-full p-2 border border-gray-300 rounded-md" />
                </div>
                <div>
                    <label className="block text-gray-700 font-semibold mb-1">Mobile Number</label>
                    <input type="tel" value={mobileNumber} onChange={e => setMobileNumber(e.target.value)} className="w-full p-2 border border-gray-300 rounded-md" placeholder="e.g., 555-123-4567" />
                </div>
                <div>
                    <label className="block text-gray-700 font-semibold mb-1">Blood Type</label>
                    <select value={bloodType} onChange={e => setBloodType(e.target.value)} className="w-full p-2 border border-gray-300 rounded-md">
                        {bloodTypes.map(bt => <option key={bt} value={bt}>{bt}</option>)}
                    </select>
                </div>
                <div>
                    <label className="block text-gray-700 font-semibold mb-1">Location</label>
                    <input type="text" value={location} onChange={e => setLocation(e.target.value)} className="w-full p-2 border border-gray-300 rounded-md" placeholder="e.g., New York, USA" />
                </div>
                <button onClick={handleSave} className="w-full bg-primary text-white py-2 rounded-lg font-semibold hover:bg-secondary transition-colors">Save Changes</button>
            </div>
            
            <div className="mt-8 bg-white p-6 rounded-xl shadow-lg">
                 <div className="flex items-center mb-3">
                    <StarIcon className="w-8 h-8 text-yellow-500 mr-3"/>
                    <h3 className="text-2xl font-bold text-dark">Subscription Status</h3>
                </div>
                {userProfile.subscriptionTier !== 'Free' ? (
                    <div className="text-center p-4 bg-green-100 text-green-800 rounded-lg">
                        <p className="font-semibold">Current Plan: {userProfile.subscriptionTier} Care</p>
                    </div>
                ) : (
                     <div className="text-center">
                        <p className="text-gray-600 mb-4">You are currently on the Free plan.</p>
                        <button onClick={() => onNavigate('subscriptions')} className="w-full bg-accent text-white py-2 rounded-lg font-semibold hover:opacity-90 transition-opacity">View Plans</button>
                    </div>
                )}
            </div>
        </div>
    );
};

// ALARMS PAGE
const AlarmsPage = ({ alarms, setAlarms, newAlarmMed, clearNewAlarmMed, medsForAlarm }: { 
    alarms: Alarm[]; 
    setAlarms: React.Dispatch<React.SetStateAction<Alarm[]>>; 
    newAlarmMed: Medication | null; 
    clearNewAlarmMed: () => void;
    medsForAlarm: Medication[] | null;
}) => {
    const [time, setTime] = useState("09:00");
    const [medicationName, setMedicationName] = useState("");

    React.useEffect(() => {
        if (newAlarmMed) {
            setMedicationName(newAlarmMed.name);
            clearNewAlarmMed();
        }
    }, [newAlarmMed, clearNewAlarmMed]);

    const addAlarm = () => {
        if (medicationName && time) {
            const newAlarm = { id: Date.now(), medicationName, time };
            setAlarms(prevAlarms => [...prevAlarms, newAlarm].sort((a, b) => a.time.localeCompare(b.time)));
            setMedicationName("");
        }
    };
    
    const deleteAlarm = (id: number) => {
        setAlarms(alarms.filter(alarm => alarm.id !== id));
    }

    return (
        <div className="p-6 max-w-2xl mx-auto">
            <h2 className="text-3xl font-bold text-dark mb-6">Medication Alarms</h2>
            
            {medsForAlarm && medsForAlarm.length > 0 && (
                <div className="bg-white p-6 rounded-xl shadow-lg mb-6">
                    <h3 className="text-xl font-semibold mb-3 text-primary">Quick Add From Last Scan</h3>
                    <p className="text-gray-500 mb-4 text-sm">Click a medication below to quickly add a reminder for it.</p>
                    <div className="flex flex-wrap gap-2">
                        {medsForAlarm.map(med => (
                            <button 
                                key={med.name} 
                                onClick={() => setMedicationName(med.name)}
                                className="bg-light text-primary px-3 py-1 rounded-full text-sm font-medium hover:bg-secondary hover:text-white transition-colors focus:outline-none focus:ring-2 focus:ring-secondary"
                            >
                                {med.name}
                            </button>
                        ))}
                    </div>
                </div>
            )}

            <div className="bg-white p-6 rounded-xl shadow-lg mb-6">
                <h3 className="text-xl font-semibold mb-4">Set a New Reminder</h3>
                <div className="flex flex-col sm:flex-row gap-4">
                    <input type="text" placeholder="Medication Name" value={medicationName} onChange={e => setMedicationName(e.target.value)} className="flex-grow p-2 border rounded-md" />
                    <input type="time" value={time} onChange={e => setTime(e.target.value)} className="p-2 border rounded-md" />
                    <button onClick={addAlarm} className="bg-primary text-white px-4 py-2 rounded-lg font-semibold hover:bg-secondary transition-colors">Add</button>
                </div>
            </div>
            <div className="space-y-4">
                {alarms.length === 0 ? <p className="text-center text-gray-500">No alarms set.</p> :
                    alarms.map(alarm => (
                        <div key={alarm.id} className="bg-white p-4 rounded-lg shadow-md flex justify-between items-center">
                            <div>
                                <p className="font-semibold text-lg">{alarm.medicationName}</p>
                                <p className="text-secondary font-bold text-xl">{alarm.time}</p>
                            </div>
                            <button onClick={() => deleteAlarm(alarm.id)} className="text-red-500 hover:text-red-700"><XMarkIcon className="w-6 h-6" /></button>
                        </div>
                    ))
                }
            </div>
        </div>
    );
};

// EMERGENCY PAGE
const EmergencyPage = ({ userProfile }: { userProfile: UserProfile }) => {
    // Mock data for other users in the network
    const mockUsers = [
        { name: 'John Smith', bloodType: 'O+', location: 'New York, USA' },
        { name: 'Maria Garcia', bloodType: 'A-', location: 'New York, USA' },
        { name: 'David Lee', bloodType: 'O+', location: 'New York, USA' },
        { name: 'Aisha Khan', bloodType: 'B+', location: 'Los Angeles, USA' },
        { name: 'Chen Wei', bloodType: 'O+', location: 'Los Angeles, USA' },
        { name: 'Fatima Al-Fassi', bloodType: 'AB-', location: 'New York, USA' },
        { name: 'Liam Murphy', bloodType: 'O-', location: 'New York, USA' },
        { name: 'Sofia Rossi', bloodType: 'O+', location: 'New York, USA' },
    ];

    const [isSending, setIsSending] = useState(false);
    const [responders, setResponders] = useState<(typeof mockUsers) | null>(null);

    const sendAlert = () => {
        setIsSending(true);
        setResponders(null);

        // Simulate a network request
        setTimeout(() => {
            const nearbyResponders = mockUsers.filter(user => 
                user.bloodType === userProfile.bloodType &&
                user.location === userProfile.location &&
                user.name !== userProfile.name // Don't notify yourself
            );
            setResponders(nearbyResponders);
            setIsSending(false);
        }, 2000); // 2 second delay to simulate sending
    };

    const handleReset = () => {
        setResponders(null);
        setIsSending(false);
    }

    if (responders !== null) {
        return (
            <div className="p-6 max-w-lg mx-auto text-center">
                <h2 className="text-3xl font-bold text-dark mb-4">Alert Sent</h2>
                {responders.length > 0 ? (
                    <div className="bg-white p-6 rounded-xl shadow-lg">
                        <CheckCircleIcon className="w-16 h-16 text-green-500 mx-auto mb-4" />
                        <p className="text-gray-700 mb-4">An emergency alert has been sent to <span className="font-bold">{responders.length}</span> nearby user(s) with your blood type (<span className="font-bold">{userProfile.bloodType}</span>).</p>
                        <div className="text-left bg-light p-4 rounded-lg">
                            <h4 className="font-semibold mb-2">Notified Responders:</h4>
                            <ul className="list-disc list-inside">
                                {responders.map(user => <li key={user.name}>{user.name}</li>)}
                            </ul>
                        </div>
                    </div>
                ) : (
                    <div className="bg-white p-6 rounded-xl shadow-lg">
                         <XMarkIcon className="w-16 h-16 text-red-500 mx-auto mb-4" />
                        <p className="text-gray-700">No nearby users with your blood type (<span className="font-bold">{userProfile.bloodType}</span>) were found in your location (<span className="font-bold">{userProfile.location}</span>).</p>
                    </div>
                )}
                <button onClick={handleReset} className="mt-6 bg-primary text-white py-2 px-6 rounded-lg font-semibold hover:bg-secondary transition-colors">
                    Back to Alert Page
                </button>
            </div>
        )
    }

    return (
        <div className="p-6 flex flex-col items-center justify-center text-center">
             <h2 className="text-3xl font-bold text-red-600 mb-4">Emergency Alert</h2>
             <p className="text-gray-600 mb-8 max-w-md">In a genuine emergency, press the button below. A simulated alert will be sent to nearby users with blood type <span className="font-bold">{userProfile.bloodType || "N/A"}</span> in <span className="font-bold">{userProfile.location || "your area"}</span>.</p>

             <button 
                onClick={sendAlert} 
                disabled={isSending}
                className="w-48 h-48 bg-red-500 text-white rounded-full flex items-center justify-center text-3xl font-bold shadow-2xl transition-all duration-300 focus:outline-none focus:ring-4 focus:ring-red-300 disabled:bg-red-400 disabled:cursor-wait relative overflow-hidden"
             >
                {isSending ? (
                    <div className="flex flex-col items-center">
                        <ButtonSpinner />
                        <span className="text-xl mt-2">Sending...</span>
                    </div>
                ) : (
                    'SOS'
                )}
             </button>
             
             {isSending && (
                 <p className="mt-8 text-gray-500">Simulating search for nearby responders...</p>
             )}
        </div>
    );
};

// HOSPITALS PAGE
const HospitalsPage = ({ userProfile, onSchedule, onShowPremiumModal }: { 
    userProfile: UserProfile;
    onSchedule: (hospital: Hospital) => void;
    onShowPremiumModal: () => void;
}) => {
    const [city, setCity] = useState('');
    const [hospitals, setHospitals] = useState<Hospital[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');

    const handleSearch = async () => {
        if (!city) {
            setError('Please enter a city name.');
            return;
        }
        setIsLoading(true);
        setError('');
        setHospitals([]);
        try {
            const result = await findHospitals(city);
            setHospitals(result);
        } catch (err: any) {
            setError(err.message);
        } finally {
            setIsLoading(false);
        }
    };

    const canSchedule = userProfile.subscriptionTier === 'Standard' || userProfile.subscriptionTier === 'Premium';

    return (
        <div className="p-6 max-w-2xl mx-auto">
            <h2 className="text-3xl font-bold text-dark mb-6">Find Hospitals</h2>
            <div className="flex gap-2 mb-6">
                <input type="text" value={city} onChange={e => setCity(e.target.value)} placeholder="Enter your city" className="flex-grow p-2 border rounded-md" />
                <button onClick={handleSearch} disabled={isLoading} className="bg-primary text-white px-6 py-2 rounded-lg font-semibold hover:bg-secondary disabled:bg-gray-400">Search</button>
            </div>
            {isLoading && <Spinner />}
            {error && <p className="text-red-500 text-center">{error}</p>}
            <div className="space-y-4">
                {hospitals.map((hospital, index) => (
                    <div key={index} className="bg-white p-4 rounded-lg shadow-md">
                        <div className="flex flex-col sm:flex-row justify-between sm:items-center">
                            <div>
                                <h3 className="font-bold text-lg text-primary">{hospital.name}</h3>
                                <p className="text-gray-600">{hospital.address}</p>
                                <p className="text-gray-600 font-semibold">{hospital.phone}</p>
                            </div>
                            <button
                                onClick={() => canSchedule ? onSchedule(hospital) : onShowPremiumModal()}
                                className="mt-3 sm:mt-0 bg-accent text-white px-4 py-2 rounded-lg hover:opacity-90 transition-opacity flex items-center justify-center text-sm"
                            >
                                <VideoCameraIcon className="w-5 h-5 mr-2" />
                                Schedule Appointment
                            </button>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};

// DOCTOR CHAT PAGE
const DoctorChatPage = ({ userProfile, onNavigate }: { userProfile: UserProfile, onNavigate: (page: string) => void }) => {
    const [chat, setChat] = React.useState<Chat | null>(null);
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [userInput, setUserInput] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [isListening, setIsListening] = useState(false);
    const chatContainerRef = React.useRef<HTMLDivElement>(null);
    const [isInitialized, setIsInitialized] = useState(false);

    React.useEffect(() => {
        try {
            const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });
            const chatInstance = ai.chats.create({
              model: 'gemini-2.5-flash',
              config: {
                systemInstruction: `You are Dr. Eva, a friendly and empathetic AI medical assistant for the MediLingua app. Your goal is to provide helpful, safe, and general medical information.
                Key Instructions:
                1. **Safety First:** You are NOT a real doctor. You cannot provide diagnoses, treatments, or prescriptions. You MUST include a disclaimer in your first message stating you are an AI and that users must consult a real healthcare professional for medical advice. If a user asks for a diagnosis, gently decline and redirect them.
                2. **Hospital & Doctor Suggestions:** If a user asks for hospital or doctor recommendations for a specific condition, you CAN provide suggestions. First, ask for their city if they haven't provided it. Then, provide a few well-known hospitals or types of specialists (e.g., 'a Cardiologist', 'an Oncologist') for that condition in that area.
                3. **Suggestion Disclaimer:** When providing suggestions, you MUST state that these are general recommendations based on publicly available information and not a personalized endorsement. Advise the user to conduct their own research.
                4. **Tone:** Keep your answers concise, empathetic, and easy to understand. The user's name is ${userProfile.name}.`,
              },
            });
            setChat(chatInstance);
             setMessages([{ role: 'model', text: `Hello ${userProfile.name}! I'm Dr. Eva, your AI health assistant. How can I help you today? \n\n*Disclaimer: I am an AI assistant. Please consult with a real healthcare professional for any medical advice or diagnosis.*` }]);
             setIsInitialized(true);
        } catch (e) {
            console.error(e);
            setMessages(prev => [...prev, { role: 'model', text: 'Sorry, I am unable to connect right now.'}])
        }
    }, [userProfile.name]);

    React.useEffect(() => {
        if (chatContainerRef.current) {
            chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
        }
    }, [messages]);

    const handleSendMessage = async () => {
        if (!userInput.trim() || isLoading || !chat) return;

        const newUserMessage: ChatMessage = { role: 'user', text: userInput };
        setMessages(prev => [...prev, newUserMessage]);
        setUserInput('');
        setIsLoading(true);

        try {
            const stream = await chat.sendMessageStream({ message: userInput });
            setIsLoading(false);
            
            let currentResponse = "";
            setMessages(prev => [...prev, { role: 'model', text: '' }]);
            
            for await (const chunk of stream) {
                currentResponse += chunk.text;
                setMessages(prev => {
                    const newMessages = [...prev];
                    newMessages[newMessages.length - 1].text = currentResponse;
                    return newMessages;
                });
            }
        } catch (error) {
            console.error(error);
            setMessages(prev => { 
                const newMessages = [...prev];
                if (newMessages[newMessages.length - 1].text === '') {
                    newMessages.pop();
                }
                return [...newMessages, { role: 'model', text: 'Sorry, something went wrong. Please try again.' }];
             });
            setIsLoading(false);
        }
    };

    const handleVoiceInput = () => {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRecognition) {
            alert("Sorry, your browser doesn't support speech recognition.");
            return;
        }
        
        const recognition = new SpeechRecognition();
        recognition.interimResults = false;
        recognition.lang = 'en-US';

        recognition.onstart = () => setIsListening(true);
        recognition.onend = () => setIsListening(false);
        recognition.onerror = (event) => {
            console.error("Speech recognition error", event.error);
            setIsListening(false);
        };
        recognition.onresult = (event) => {
            const transcript = event.results[0][0].transcript;
            setUserInput(transcript);
        };
        
        recognition.start();
    };
    
    if (!isInitialized) {
        return <div className="p-6"><Spinner /></div>;
    }

    return (
        <div className="p-6 max-w-2xl mx-auto">
            <h2 className="text-3xl font-bold text-dark mb-6 text-center">Chat with Dr. Eva</h2>
            <div className="bg-white h-[70vh] rounded-xl shadow-lg flex flex-col">
                <div ref={chatContainerRef} className="flex-grow p-4 space-y-4 overflow-y-auto">
                    {messages.map((msg, index) => (
                        <div key={index} className={`flex items-end gap-2 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                            <div className={`p-3 rounded-lg max-w-[85%] flex items-start gap-2 ${msg.role === 'user' ? 'bg-secondary text-white' : 'bg-gray-200 text-dark'}`} style={{ whiteSpace: 'pre-wrap' }}>
                                <div className="flex-grow">{msg.text}</div>
                                {msg.role === 'model' && msg.text && (
                                    <button onClick={() => speakText(msg.text, userProfile.language)} className="p-1 rounded-full hover:bg-gray-300 transition-colors flex-shrink-0 self-center">
                                        <SpeakerIcon className="w-4 h-4 text-gray-700"/>
                                    </button>
                                )}
                            </div>
                        </div>
                    ))}
                    {isLoading && messages[messages.length-1].role === 'user' && (
                         <div className="flex justify-start">
                             <div className="bg-gray-200 p-3 rounded-lg">
                                 <div className="flex items-center space-x-1">
                                    <div className="w-2 h-2 bg-primary rounded-full animate-bounce"></div>
                                    <div style={{animationDelay: '0.1s'}} className="w-2 h-2 bg-primary rounded-full animate-bounce"></div>
                                    <div style={{animationDelay: '0.2s'}} className="w-2 h-2 bg-primary rounded-full animate-bounce"></div>
                                 </div>
                             </div>
                         </div>
                    )}
                </div>
                <div className="p-4 border-t">
                    <div className="flex gap-2">
                        <input
                            type="text"
                            placeholder="Type your message..."
                            value={userInput}
                            onChange={(e) => setUserInput(e.target.value)}
                            onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
                            className="flex-grow p-2 border rounded-full"
                        />
                        <button onClick={handleVoiceInput} className={`p-3 rounded-full font-semibold transition-colors ${isListening ? 'bg-red-500 text-white animate-pulse' : 'bg-gray-200 hover:bg-gray-300'}`}>
                            <MicrophoneIcon className="w-6 h-6"/>
                        </button>
                        <button onClick={handleSendMessage} disabled={isLoading || !userInput.trim()} className="bg-primary text-white px-6 py-2 rounded-full font-semibold disabled:bg-gray-400">
                            Send
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

// SUBSCRIPTIONS PAGE
const SubscriptionsPage = ({ onSubscribe }: { onSubscribe: (tier: SubscriptionTier) => void }) => {
    const plans = [
        {
            tier: 'Basic' as SubscriptionTier,
            name: 'Basic Care',
            price: '$9.99',
            tagline: 'Quick answers for everyday concerns.',
            features: [
                '2 Chat Consultations / month',
                'General Practitioner Access',
                'Standard Response Time (24h)',
                'Prescription Analysis & Reminders',
            ],
            color: 'bg-gray-100',
            buttonColor: 'bg-primary'
        },
        {
            tier: 'Standard' as SubscriptionTier,
            name: 'Standard Care',
            price: '$29.99',
            tagline: 'Comprehensive care for you and your family.',
            features: [
                '5 Consultations / month (Chat, Voice, Video)',
                'Schedule Appointments',
                'Personalized Health Plans',
                'Priority Response Time (4h)',
            ],
            color: 'bg-white',
            buttonColor: 'bg-secondary',
            popular: true
        },
        {
            tier: 'Premium' as SubscriptionTier,
            name: 'Premium Care',
            price: '$59.99',
            tagline: 'Your 24/7 on-demand health partner.',
            features: [
                'Unlimited Consultations',
                '24/7 Availability',
                'Live AI Chat with Specialists',
                'Instant Response Time (<15min)',
            ],
            color: 'bg-gray-100',
            buttonColor: 'bg-accent'
        }
    ];

    return (
        <div className="p-6 max-w-5xl mx-auto">
            <div className="text-center mb-10">
                <h2 className="text-4xl font-bold text-dark mb-4">Choose Your Plan</h2>
                <p className="text-gray-600 max-w-2xl mx-auto">Select the perfect plan to meet your health needs, from occasional questions to round-the-clock care.</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                {plans.map(plan => (
                    <div key={plan.name} className={`rounded-xl shadow-lg p-6 flex flex-col text-center transition-all duration-300 hover:shadow-2xl hover:-translate-y-2 relative ${plan.color} ${plan.popular ? 'border-4 border-secondary' : 'border'}`}>
                        {plan.popular && <div className="absolute top-0 -translate-y-1/2 left-1/2 -translate-x-1/2 bg-secondary text-white text-xs font-bold px-3 py-1 rounded-full uppercase">Most Popular</div>}
                        <h3 className="text-2xl font-bold text-dark mt-4">{plan.name}</h3>
                        <p className="text-gray-500 mt-2 min-h-[40px]">{plan.tagline}</p>
                        <p className="text-4xl font-extrabold text-dark my-6">{plan.price}<span className="text-base font-normal text-gray-500">/month</span></p>
                        <button onClick={() => onSubscribe(plan.tier)} className={`${plan.buttonColor} text-white font-bold py-3 rounded-lg w-full hover:opacity-90 transition-opacity`}>
                            Choose Plan
                        </button>
                        <ul className="space-y-4 mt-8 text-left text-gray-600 flex-grow">
                            {plan.features.map(feature => (
                                <li key={feature} className="flex items-start">
                                    <CheckCircleIcon className="w-5 h-5 text-green-500 mr-2 flex-shrink-0 mt-0.5" />
                                    <span>{feature}</span>
                                </li>
                            ))}
                        </ul>
                    </div>
                ))}
            </div>
            <p className="text-xs text-gray-400 mt-8 text-center italic">Note: All doctor interactions are simulated for demonstration purposes in this app.</p>
        </div>
    );
};


// SUBSCRIPTION SUCCESS PAGE
const SubscriptionSuccessPage = ({ onNavigate }: { onNavigate: (page: string) => void; }) => (
    <div className="p-6 max-w-2xl mx-auto text-center">
        <div className="bg-white p-8 rounded-xl shadow-lg">
            <CheckCircleIcon className="w-20 h-20 text-green-500 mx-auto mb-4" />
            <h2 className="text-3xl font-bold text-dark mb-2">Subscription Successful!</h2>
            <p className="text-gray-600 mb-8">Welcome to MediLingua Premium! Explore the exclusive features you've just unlocked.</p>
            
            <div className="space-y-4 mb-8">
                <button
                    onClick={() => onNavigate('hospitals')}
                    className="w-full bg-accent text-white py-3 rounded-lg text-lg font-semibold hover:opacity-90 transition-opacity flex items-center justify-center gap-3"
                >
                    <VideoCameraIcon className="w-6 h-6"/> Schedule an Appointment
                </button>
                 <button
                    onClick={() => onNavigate('doctorSelection')}
                    className="w-full bg-secondary text-white py-3 rounded-lg text-lg font-semibold hover:opacity-90 transition-opacity flex items-center justify-center gap-3"
                >
                    <UserGroupIcon className="w-6 h-6"/> Chat with a Doctor
                </button>
                 <button
                    onClick={() => onNavigate('personalizedSuggestions')}
                    className="w-full bg-primary text-white py-3 rounded-lg text-lg font-semibold hover:opacity-90 transition-opacity flex items-center justify-center gap-3"
                >
                    <ClipboardIcon className="w-6 h-6"/> Get a Personalized Plan
                </button>
            </div>
            
            <button
                onClick={() => onNavigate('dashboard')}
                className="text-primary hover:underline"
            >
                Go to Dashboard
            </button>
        </div>
    </div>
);

// SCHEDULE APPOINTMENT PAGE
const ScheduleAppointmentPage = ({ hospital, doctors, onConfirmAppointment }: { 
    hospital: Hospital;
    doctors: Doctor[];
    onConfirmAppointment: (hospital: Hospital, type: 'Video Call' | 'Phone Call' | 'Chat', doctor: Doctor) => void;
}) => {
    const [step, setStep] = useState(1);
    const [consultationType, setConsultationType] = useState<'Video Call' | 'Phone Call' | 'Chat'>('Video Call');
    const [selectedDoctorId, setSelectedDoctorId] = useState<number>(doctors[0].id);
    const [confirmedAppointment, setConfirmedAppointment] = useState<{ type: string; doctor: Doctor } | null>(null);

    const handleConfirm = (e: React.FormEvent) => {
        e.preventDefault();
        const selectedDoctor = doctors.find(d => d.id === selectedDoctorId);
        if (!selectedDoctor) return;

        onConfirmAppointment(hospital, consultationType, selectedDoctor);
        setConfirmedAppointment({ type: consultationType, doctor: selectedDoctor });

        setStep(2);
    }
    
    if (step === 2 && confirmedAppointment) {
        return (
            <div className="p-6 max-w-lg mx-auto text-center">
                <div className="bg-white p-8 rounded-xl shadow-lg">
                    <CheckCircleIcon className="w-20 h-20 text-green-500 mx-auto mb-4" />
                    <h2 className="text-3xl font-bold text-dark mb-2">Appointment Confirmed!</h2>
                    <p className="text-gray-600 mb-8">Your <span className="font-semibold">{confirmedAppointment.type}</span> with <span className="font-semibold">{confirmedAppointment.doctor.name}</span> at <span className="font-semibold">{hospital.name}</span> has been scheduled. (This is a simulation).</p>
                    
                    {confirmedAppointment.type === 'Video Call' && (
                        <button
                            onClick={() => (window as any)._medilingua_navigate('zoomConnecting')}
                            className="w-full bg-blue-500 text-white py-3 rounded-lg font-semibold hover:bg-blue-600 transition-colors flex items-center justify-center gap-2"
                        >
                           <ZoomIcon className="w-6 h-6" />
                           Join Zoom Meeting
                        </button>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div className="p-6 max-w-lg mx-auto">
            <h2 className="text-3xl font-bold text-dark mb-2">Schedule Appointment</h2>
            <p className="text-gray-600 mb-6">You are booking an appointment at <span className="font-semibold">{hospital.name}</span>.</p>
            <form onSubmit={handleConfirm} className="bg-white p-6 rounded-xl shadow-lg space-y-6">
                <div>
                    <label className="block text-gray-700 font-semibold mb-2">Select Doctor</label>
                    <div className="space-y-2">
                        {doctors.map(doctor => {
                            const isSelected = selectedDoctorId === doctor.id;
                            return (
                                <div 
                                    key={doctor.id} 
                                    onClick={() => setSelectedDoctorId(doctor.id)}
                                    className={`p-3 border rounded-lg flex items-center gap-4 cursor-pointer transition-all duration-200 ${
                                        isSelected 
                                        ? 'border-primary bg-light shadow-md' 
                                        : 'border-gray-300 bg-white hover:border-secondary'
                                    }`}
                                >
                                    <img src={doctor.avatarUrl} alt={doctor.name} className="w-12 h-12 rounded-full object-cover"/>
                                    <div>
                                        <p className={`font-semibold ${isSelected ? 'text-primary' : 'text-dark'}`}>{doctor.name}</p>
                                        <p className="text-sm text-gray-500">{doctor.specialty}</p>
                                    </div>
                                    {isSelected && <CheckCircleIcon className="w-6 h-6 text-primary ml-auto flex-shrink-0" />}
                                </div>
                            );
                        })}
                    </div>
                </div>
                <div>
                    <label className="block text-gray-700 font-semibold mb-2">Consultation Type</label>
                    <div className="grid grid-cols-3 gap-2">
                        {(['Video Call', 'Phone Call', 'Chat'] as const).map(type => {
                            const isActive = consultationType === type;
                            const Icon = type === 'Video Call' ? VideoCameraIcon : type === 'Phone Call' ? PhoneIcon : ChatBubbleIcon;
                            return (
                                <button
                                    key={type}
                                    type="button"
                                    onClick={() => setConsultationType(type)}
                                    className={`p-3 border rounded-lg flex flex-col items-center justify-center transition-all duration-200 ${
                                        isActive
                                        ? 'bg-primary text-white border-primary shadow-md'
                                        : 'bg-gray-50 text-gray-600 hover:bg-gray-100 hover:border-gray-400'
                                    }`}
                                >
                                    <Icon className="w-6 h-6 mb-1"/>
                                    <span className="text-sm font-medium">{type}</span>
                                </button>
                            )
                        })}
                    </div>
                </div>
                <div>
                    <label className="block text-gray-700 font-semibold mb-2">Select Date & Time</label>
                    <input type="datetime-local" className="w-full p-3 border border-gray-300 rounded-md" required />
                </div>
                <button type="submit" className="w-full bg-primary text-white py-3 rounded-lg font-semibold hover:bg-secondary transition-colors text-lg">Confirm Appointment</button>
            </form>
        </div>
    );
}

// PREMIUM MODAL
const PremiumModal = ({ onNavigate, onClose }: { onNavigate: (page: string) => void; onClose: () => void; }) => (
    <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
        <div className="bg-white rounded-xl shadow-2xl p-8 max-w-sm w-full text-center relative">
            <button onClick={onClose} className="absolute top-2 right-2 p-2 text-gray-400 hover:text-gray-600">
                <XMarkIcon className="w-6 h-6" />
            </button>
            <StarIcon className="w-16 h-16 text-yellow-400 mx-auto mb-4" />
            <h3 className="text-2xl font-bold text-dark mb-2">Premium Feature</h3>
            <p className="text-gray-600 mb-6">Scheduling appointments requires a Standard or Premium plan.</p>
            <button onClick={() => onNavigate('subscriptions')} className="w-full bg-accent text-white py-2 rounded-lg font-semibold hover:opacity-90 transition-opacity">
                View Plans
            </button>
        </div>
    </div>
);

// PERSONALIZED SUGGESTIONS PAGE
const PersonalizedSuggestionsPage = ({userProfile}: {userProfile: UserProfile}) => {
    const [goals, setGoals] = useState('');
    const [suggestions, setSuggestions] = useState<string[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [error, setError] = useState('');

    const canGenerate = userProfile.subscriptionTier === 'Standard' || userProfile.subscriptionTier === 'Premium';

    if (!canGenerate) {
        return (
            <div className="p-6 text-center">
                <p className="text-lg text-red-500">This is a premium feature.</p>
                <p className="text-gray-600 mt-2">Please upgrade to a Standard or Premium plan to get personalized suggestions.</p>
            </div>
        )
    }

    const handleGenerate = async () => {
        if (!goals.trim()) {
            setError('Please describe your health goals.');
            return;
        }
        setIsLoading(true);
        setError('');
        setSuggestions([]);
        try {
            const result = await getPersonalizedSuggestions(goals);
            setSuggestions(result);
        } catch (err: any) {
            setError(err.message);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="p-6 max-w-2xl mx-auto">
            <h2 className="text-3xl font-bold text-dark mb-4">Personalized Health Plan</h2>
            <p className="text-gray-600 mb-6">Describe your wellness goals, and our AI will generate some personalized, non-medical suggestions to help you get started.</p>
            
            <div className="bg-white p-6 rounded-xl shadow-lg mb-6">
                <label htmlFor="goals" className="block text-gray-700 font-semibold mb-2">My Health Goals</label>
                <textarea
                    id="goals"
                    value={goals}
                    onChange={(e) => setGoals(e.target.value)}
                    placeholder="e.g., I want to improve my diet, manage stress, and be more active."
                    className="w-full p-3 border border-gray-300 rounded-md h-28"
                    rows={4}
                />
                <button onClick={handleGenerate} disabled={isLoading} className="mt-4 w-full bg-primary text-white py-3 rounded-lg font-semibold hover:bg-secondary transition-colors disabled:bg-gray-400 flex items-center justify-center">
                    {isLoading ? <ButtonSpinner /> : 'Generate My Plan'}
                </button>
            </div>

            {error && <p className="text-red-500 text-center mb-4">{error}</p>}
            
            {suggestions.length > 0 && (
                <div className="bg-white p-6 rounded-xl shadow-lg">
                    <h3 className="text-xl font-semibold text-primary mb-4">Your AI-Generated Plan</h3>
                    <div className="bg-yellow-100 border-l-4 border-yellow-500 text-yellow-800 p-4 mb-4 rounded-md">
                        <p><span className="font-bold">Disclaimer:</span> This is an AI-generated plan and not a substitute for professional medical advice. Always consult a doctor for health concerns.</p>
                    </div>
                    <ul className="list-disc list-inside space-y-3 text-gray-700">
                        {suggestions.map((tip, index) => <li key={index}>{tip}</li>)}
                    </ul>
                </div>
            )}
        </div>
    );
};

// DOCTOR SELECTION PAGE
const DoctorSelectionPage = ({ doctors, onSelectDoctor }: { doctors: Doctor[]; onSelectDoctor: (doctor: Doctor) => void; }) => {
    const statusStyles = {
        Online: { dot: 'bg-green-500', text: 'text-green-600', button: 'bg-primary hover:bg-secondary' },
        Busy: { dot: 'bg-orange-500', text: 'text-orange-600', button: 'bg-gray-400 cursor-not-allowed' },
        Offline: { dot: 'bg-gray-400', text: 'text-gray-500', button: 'bg-gray-400 cursor-not-allowed' },
    };

    return (
        <div className="p-6 max-w-2xl mx-auto">
            <h2 className="text-3xl font-bold text-dark mb-6">Select a Doctor</h2>
            <div className="space-y-6">
                {doctors.map(doctor => (
                    <div key={doctor.id} className="bg-white p-6 rounded-xl shadow-lg flex items-center justify-between gap-6 transition-all duration-300 hover:shadow-2xl hover:scale-105">
                        <div className="flex items-center gap-5">
                            <img src={doctor.avatarUrl} alt={doctor.name} className="w-20 h-20 rounded-full object-cover border-4 border-gray-200 shadow-md"/>
                            <div>
                                <h3 className="font-bold text-xl text-dark">{doctor.name}</h3>
                                <p className="text-gray-500">{doctor.specialty}</p>
                                <div className="flex items-center gap-2 mt-1">
                                    <span className={`w-3 h-3 rounded-full ${statusStyles[doctor.status].dot}`}></span>
                                    <span className={`text-sm font-semibold ${statusStyles[doctor.status].text}`}>{doctor.status}</span>
                                </div>
                            </div>
                        </div>
                        <button
                            onClick={() => onSelectDoctor(doctor)}
                            disabled={doctor.status !== 'Online'}
                            className={`px-5 py-2.5 text-white font-semibold rounded-lg transition-colors ${statusStyles[doctor.status].button} flex-shrink-0`}
                        >
                            Start Chat
                        </button>
                    </div>
                ))}
            </div>
            <p className="text-xs text-gray-400 mt-8 text-center italic">Doctor statuses are simulated and update periodically.</p>
        </div>
    );
};


// LIVE DOCTOR CHAT PAGE
const LiveDoctorChatPage = ({ userProfile, doctor }: { userProfile: UserProfile, doctor: Doctor }) => {
    const [chat, setChat] = React.useState<Chat | null>(null);
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [userInput, setUserInput] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const chatContainerRef = React.useRef<HTMLDivElement>(null);
    const isPremium = userProfile.subscriptionTier === 'Premium';

    React.useEffect(() => {
        if (!isPremium || !doctor) return;
        try {
            const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });
            const chatInstance = ai.chats.create({
              model: 'gemini-2.5-flash',
              config: {
                systemInstruction: `You are ${doctor.name}, a professional and empathetic ${doctor.specialty} specialist providing a premium consultation on the MediLingua app.
                1. **Persona**: You are knowledgeable, reassuring, and professional. You are not a general assistant; you are a specialist in ${doctor.specialty}.
                2. **Safety First**: Your very first message MUST include a clear disclaimer that you are an AI simulation and not a real doctor, and that the user must consult a real healthcare professional for any medical advice or diagnosis. This is critical.
                3. **Interaction**: Engage in a helpful conversation, but gently decline to provide diagnoses or prescriptions, redirecting them to real doctors for such matters.`,
              },
            });
            setChat(chatInstance);
            chatInstance.sendMessage({ message: `Initial greeting for user ${userProfile.name}` }).then(response => {
                setMessages([{ role: 'model', text: response.text }]);
            });
        } catch (e) {
            console.error(e);
            setMessages([{ role: 'model', text: 'Sorry, the specialist is unavailable right now.'}]);
        }
    }, [isPremium, doctor, userProfile.name]);

    React.useEffect(() => {
        if (chatContainerRef.current) {
            chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
        }
    }, [messages]);
    
    if (!isPremium) {
         return (
            <div className="p-6 text-center">
                <p className="text-lg text-red-500">This is a Premium feature.</p>
                <p className="text-gray-600 mt-2">Please upgrade to the Premium plan to access live chat with a specialist.</p>
            </div>
        )
    }

    const handleSendMessage = async () => {
        if (!userInput.trim() || isLoading || !chat) return;
        const newUserMessage: ChatMessage = { role: 'user', text: userInput };
        setMessages(prev => [...prev, newUserMessage]);
        setUserInput('');
        setIsLoading(true);

        try {
            const response = await chat.sendMessage({ message: userInput });
            setMessages(prev => [...prev, { role: 'model', text: response.text }]);
        } catch (error) {
            console.error(error);
            setMessages(prev => [...prev, { role: 'model', text: 'Sorry, I encountered an error. Please try again.' }]);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="p-6 max-w-2xl mx-auto">
            <h2 className="text-3xl font-bold text-dark mb-6 text-center">Live Chat with a Doctor</h2>
            <div className="bg-white h-[70vh] rounded-xl shadow-lg flex flex-col">
                <div className="p-4 border-b flex items-center gap-4">
                     <img src={doctor.avatarUrl} alt={doctor.name} className="w-12 h-12 rounded-full object-cover"/>
                    <div>
                        <p className="font-semibold text-lg text-primary">{doctor.name} ({doctor.specialty})</p>
                        <div className="flex items-center gap-2 text-sm text-green-600">
                            <span className="w-2 h-2 bg-green-500 rounded-full"></span>
                            Online
                        </div>
                    </div>
                </div>
                <div ref={chatContainerRef} className="flex-grow p-4 space-y-4 overflow-y-auto">
                   {messages.map((msg, index) => (
                        <div key={index} className={`flex items-end gap-2 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                            <div className={`p-3 rounded-lg max-w-[85%] ${msg.role === 'user' ? 'bg-secondary text-white' : 'bg-gray-200 text-dark'}`}>
                                {msg.text}
                            </div>
                        </div>
                    ))}
                    {isLoading && (
                         <div className="flex justify-start">
                             <div className="bg-gray-200 p-3 rounded-lg">
                                 <div className="flex items-center space-x-1">
                                    <div className="w-2 h-2 bg-primary rounded-full animate-bounce"></div>
                                 </div>
                             </div>
                         </div>
                    )}
                </div>
                <div className="p-4 border-t">
                    <div className="flex gap-2">
                        <input
                            type="text"
                            placeholder="Type your message..."
                            value={userInput}
                            onChange={(e) => setUserInput(e.target.value)}
                            onKeyPress={(e) => e.key === 'Enter' && handleSendMessage()}
                            className="flex-grow p-2 border rounded-full"
                        />
                        <button onClick={handleSendMessage} disabled={isLoading || !userInput.trim()} className="bg-primary text-white px-6 py-2 rounded-full font-semibold disabled:bg-gray-400">
                            Send
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

// ZOOM CONNECTING PAGE
const ZoomConnectingPage = ({ onConnected }: { onConnected: () => void; }) => {
    const [status, setStatus] = useState('Connecting to meeting...');
    const [showHostButton, setShowHostButton] = useState(false);

    React.useEffect(() => {
        const timer1 = setTimeout(() => setStatus('Authenticating user...'), 1500);
        const timer2 = setTimeout(() => {
            setStatus('Waiting for host to start the meeting...');
            setShowHostButton(true);
        }, 3000);

        return () => {
            clearTimeout(timer1);
            clearTimeout(timer2);
        };
    }, []);

    return (
        <div className="p-6 h-[calc(100vh-68px)] flex flex-col items-center justify-center text-center bg-gray-800 text-white">
            <ZoomIcon className="w-24 h-24 mb-8" />
            <h2 className="text-3xl font-bold mb-4">Joining Video Call...</h2>
            <p className="text-gray-300 text-lg mb-8">{status}</p>
            {!showHostButton ? (
                <div className="w-32 h-2 bg-gray-600 rounded-full overflow-hidden">
                    <div className="h-full bg-blue-500 w-full animate-[stripes_2s_linear_infinite]" style={{ backgroundSize: '20px 20px', backgroundImage: 'linear-gradient(45deg, rgba(255, 255, 255, .15) 25%, transparent 25%, transparent 50%, rgba(255, 255, 255, .15) 50%, rgba(255, 255, 255, .15) 75%, transparent 75%, transparent)' }}></div>
                </div>
            ) : (
                <button 
                    onClick={onConnected}
                    className="mt-4 bg-secondary text-white font-bold py-3 px-6 rounded-lg hover:opacity-90 transition-opacity"
                >
                    Start Meeting (as Host)
                </button>
            )}
        </div>
    );
};


// VIDEO CALL PAGE
const VideoCallPage = ({ doctor, onEndCall }: { doctor: Doctor; onEndCall: () => void; }) => {
    const userVideoRef = React.useRef<HTMLVideoElement>(null);
    const doctorVideoRef = React.useRef<HTMLVideoElement>(null);
    const [stream, setStream] = React.useState<MediaStream | null>(null);
    const [isUserMuted, setIsUserMuted] = React.useState(false);
    const [isCameraOff, setIsCameraOff] = React.useState(false);
    
    const [isConnecting, setIsConnecting] = React.useState(true);
    const [isDoctorMuted, setIsDoctorMuted] = React.useState(true);
    const [selectedDoctorVideo, setSelectedDoctorVideo] = React.useState('');

    const doctorVideos = [
        "https://assets.mixkit.co/videos/preview/mixkit-doctor-in-a-video-conference-2336-large.mp4",
        "https://assets.mixkit.co/videos/preview/mixkit-female-doctor-in-a-video-conference-2335-large.mp4",
        "https://assets.mixkit.co/videos/preview/mixkit-doctor-having-a-virtual-consultation-41901-large.mp4",
        "https://assets.mixkit.co/videos/preview/mixkit-woman-doctor-giving-a-remote-consultation-41904-large.mp4"
    ];

    React.useEffect(() => {
        const randomIndex = Math.floor(Math.random() * doctorVideos.length);
        setSelectedDoctorVideo(doctorVideos[randomIndex]);

        const timer = setTimeout(() => {
            setIsConnecting(false);
        }, 2500);

        return () => clearTimeout(timer);
    }, []);

    // Get user media stream and attach it reliably
    React.useEffect(() => {
        // Exit if we are still in the "connecting" phase
        if (isConnecting) {
            return;
        }

        let mediaStream: MediaStream;
        navigator.mediaDevices.getUserMedia({ video: true, audio: true })
            .then(stream => {
                mediaStream = stream;
                setStream(stream);
                if (userVideoRef.current) {
                    userVideoRef.current.srcObject = stream;
                }
            })
            .catch(err => {
                console.error("Error accessing media devices.", err);
                alert("Could not access camera or microphone. Please check browser permissions.");
                onEndCall();
            });

        // Cleanup function to stop all tracks when the component unmounts or reconnects
        return () => {
            if (mediaStream) {
                mediaStream.getTracks().forEach(track => track.stop());
            }
        };
    }, [isConnecting, onEndCall]);
    
    const toggleUserMute = () => {
        if (stream) {
            stream.getAudioTracks().forEach(track => track.enabled = !track.enabled);
            setIsUserMuted(!isUserMuted);
        }
    };

    const toggleCamera = () => {
        if (stream) {
            stream.getVideoTracks().forEach(track => track.enabled = !track.enabled);
            setIsCameraOff(!isCameraOff);
        }
    };

    const toggleDoctorAudio = () => {
        setIsDoctorMuted(!isDoctorMuted);
    };
    
    if (isConnecting) {
        return (
            <div className="p-6 h-[calc(100vh-68px)] flex flex-col items-center justify-center text-center bg-dark text-white">
                <Spinner />
                <h2 className="text-2xl font-bold mt-4">Doctor is connecting...</h2>
                <p className="text-gray-300">Please wait a moment.</p>
            </div>
        );
    }

    return (
        <div className="bg-dark h-[calc(100vh-68px)] flex flex-col relative text-white overflow-hidden">
            <video 
                ref={doctorVideoRef}
                src={selectedDoctorVideo}
                autoPlay 
                playsInline 
                loop
                muted={isDoctorMuted}
                className="absolute top-0 left-0 w-full h-full object-cover" 
            />
            <div className="absolute top-0 left-0 w-full h-full bg-black/30"></div>
            
            <div className="relative z-10 p-4 flex flex-col items-center justify-center text-center">
                 <img src={doctor.avatarUrl} alt={doctor.name} className="w-16 h-16 rounded-full object-cover mb-2 border-2 border-white"/>
                 <h2 className="text-2xl font-bold">Video Call with {doctor.name}</h2>
                 <p className="text-gray-300">({doctor.specialty})</p>
            </div>

            <div className="absolute z-10 top-6 right-6 w-1/4 max-w-[200px] min-w-[120px] rounded-lg overflow-hidden shadow-lg border-2 border-secondary aspect-video bg-black">
                <video ref={userVideoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
                 {isCameraOff && (
                    <div className="absolute inset-0 bg-dark flex items-center justify-center">
                       <VideoCameraSlashIcon className="w-10 h-10 text-gray-400"/>
                    </div>
                )}
                 <p className="absolute bottom-2 left-2 bg-black/50 px-2 py-1 rounded text-xs">You</p>
            </div>
            
            <p className="absolute z-10 bottom-[100px] left-1/2 -translate-x-1/2 bg-black/50 px-3 py-1 rounded text-sm">{doctor.name}</p>

            <div className="absolute z-20 bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-4 bg-black/50 p-3 rounded-full">
                <button onClick={toggleUserMute} className={`p-3 rounded-full ${isUserMuted ? 'bg-red-500' : 'bg-gray-600'} hover:bg-gray-500 transition-colors`}>
                    {isUserMuted ? <MicrophoneSlashIcon className="w-6 h-6"/> : <MicrophoneIcon className="w-6 h-6"/>}
                </button>
                <button onClick={toggleCamera} className={`p-3 rounded-full ${isCameraOff ? 'bg-red-500' : 'bg-gray-600'} hover:bg-gray-500 transition-colors`}>
                     {isCameraOff ? <VideoCameraSlashIcon className="w-6 h-6"/> : <VideoCameraIcon className="w-6 h-6"/>}
                </button>
                <button onClick={toggleDoctorAudio} className={`p-3 rounded-full ${isDoctorMuted ? 'bg-gray-600' : 'bg-secondary'} hover:bg-gray-500 transition-colors`}>
                    {isDoctorMuted ? <SpeakerOffIcon className="w-6 h-6"/> : <SpeakerIcon className="w-6 h-6"/>}
                </button>
                <button onClick={onEndCall} className="p-3 rounded-full bg-red-600 hover:bg-red-700 transition-colors transform rotate-[135deg]">
                    <PhoneIcon className="w-6 h-6"/>
                </button>
            </div>
        </div>
    );
};


// PHONE CALL PAGE
const PhoneCallPage = ({ doctor, onEndCall }: { doctor: Doctor; onEndCall: () => void; }) => {
    const [elapsedTime, setElapsedTime] = useState(0);
    const [isMuted, setIsMuted] = useState(false);

    React.useEffect(() => {
        const timer = setInterval(() => {
            setElapsedTime(prev => prev + 1);
        }, 1000);
        return () => clearInterval(timer);
    }, []);

    const formatTime = (seconds: number) => {
        const mins = Math.floor(seconds / 60).toString().padStart(2, '0');
        const secs = (seconds % 60).toString().padStart(2, '0');
        return `${mins}:${secs}`;
    }

    return (
        <div className="p-6 h-[calc(100vh-68px)] flex flex-col items-center justify-center text-center bg-dark text-white">
            <div className="flex flex-col items-center">
                 <img src={doctor.avatarUrl} alt={doctor.name} className="w-32 h-32 rounded-full object-cover mb-6 border-4 border-secondary"/>
                <h2 className="text-3xl font-bold">{doctor.name}</h2>
                <p className="text-gray-300 text-lg mb-2">{doctor.specialty}</p>
                <p className="text-xl font-mono">{formatTime(elapsedTime)}</p>
            </div>

            <div className="absolute bottom-16 left-1/2 -translate-x-1/2 flex items-center gap-6">
                <button onClick={() => setIsMuted(!isMuted)} className="flex flex-col items-center gap-1 text-gray-300">
                    <div className={`p-4 rounded-full ${isMuted ? 'bg-white' : 'bg-gray-600/50'} transition-colors`}>
                        {isMuted ? <MicrophoneSlashIcon className="w-8 h-8 text-dark" /> : <MicrophoneIcon className="w-8 h-8 text-white" />}
                    </div>
                    <span className="text-sm">{isMuted ? 'Unmute' : 'Mute'}</span>
                </button>

                <button onClick={onEndCall} className="p-5 rounded-full bg-red-600 hover:bg-red-700 transition-colors transform rotate-[135deg]">
                    <PhoneIcon className="w-10 h-10" />
                </button>
                
                 <button className="flex flex-col items-center gap-1 text-gray-300" onClick={() => alert("Speakerphone toggled (simulation).")}>
                    <div className="p-4 rounded-full bg-gray-600/50">
                        <SpeakerIcon className="w-8 h-8 text-white" />
                    </div>
                     <span className="text-sm">Speaker</span>
                </button>
            </div>
        </div>
    );
};



// MAIN APP COMPONENT
export default function App() {
    const [currentPage, setCurrentPage] = useState('dashboard');
    const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);
    const [analysisError, setAnalysisError] = useState('');
    const [userProfile, setUserProfile] = useState<UserProfile>({ name: 'Alex', mobileNumber: '555-123-4567', bloodType: 'O+', location: 'New York, USA', subscriptionTier: 'Free', language: 'English' });
    const [alarms, setAlarms] = useState<Alarm[]>([]);
    const [newAlarmMed, setNewAlarmMed] = useState<Medication | null>(null);
    const [medsForAlarm, setMedsForAlarm] = useState<Medication[] | null>(null);
    const [showPremiumModal, setShowPremiumModal] = useState(false);
    const [selectedHospital, setSelectedHospital] = useState<Hospital | null>(null);
    const [confirmedAppointment, setConfirmedAppointment] = useState<{ hospital: Hospital; doctor: Doctor; type: string; } | null>(null);
    const [doctors, setDoctors] = useState<Doctor[]>([
        { id: 1, name: 'Dr. Anderson', specialty: 'Cardiologist', status: 'Online', avatarUrl: 'https://images.pexels.com/photos/5215024/pexels-photo-5215024.jpeg?auto=compress&cs=tinysrgb&w=1260&h=750&dpr=1' },
        { id: 2, name: 'Dr. Chen', specialty: 'Neurologist', status: 'Online', avatarUrl: 'https://images.pexels.com/photos/5452293/pexels-photo-5452293.jpeg?auto=compress&cs=tinysrgb&w=1260&h=750&dpr=1' },
        { id: 3, name: 'Dr. Patel', specialty: 'Oncologist', status: 'Busy', avatarUrl: 'https://images.pexels.com/photos/8460157/pexels-photo-8460157.jpeg?auto=compress&cs=tinysrgb&w=1260&h=750&dpr=1' },
        { id: 4, name: 'Dr. Williams', specialty: 'Pediatrician', status: 'Offline', avatarUrl: 'https://images.pexels.com/photos/5407206/pexels-photo-5407206.jpeg?auto=compress&cs=tinysrgb&w=1260&h=750&dpr=1' },
    ]);
    const [selectedDoctor, setSelectedDoctor] = useState<Doctor | null>(null);

    React.useEffect(() => {
        const interval = setInterval(() => {
            setDoctors(prevDoctors => {
                return prevDoctors.map(doc => {
                    const rand = Math.random();
                    let newStatus: Doctor['status'] = doc.status;
                    if (rand < 0.15) newStatus = 'Online';
                    else if (rand < 0.25) newStatus = 'Busy';
                    else if (rand < 0.35) newStatus = 'Offline';
                    return { ...doc, status: newStatus };
                });
            });
        }, 5000); // Update every 5 seconds

        // Expose navigate function globally for the ScheduleAppointmentPage to use
        (window as any)._medilingua_navigate = navigate;

        return () => {
            clearInterval(interval);
            delete (window as any)._medilingua_navigate;
        };
    }, []);


    React.useEffect(() => {
        // Clean up prescription context when leaving the alarms page
        if (currentPage !== 'alarms' && medsForAlarm) {
            setMedsForAlarm(null);
        }
    }, [currentPage, medsForAlarm]);

    const handleAnalysisComplete = (result: AnalysisResult | null, error: string) => {
        setAnalysisResult(result);
        setAnalysisError(error);
    };

    const handleSetAlarm = (med: Medication, allMeds: Medication[]) => {
        setNewAlarmMed(med);
        setMedsForAlarm(allMeds);
        setCurrentPage('alarms');
    };
    
    const clearNewAlarmMed = () => setNewAlarmMed(null);

    const handleSubscribe = (tier: SubscriptionTier) => {
        setUserProfile({ ...userProfile, subscriptionTier: tier });
        setCurrentPage('subscriptionSuccess');
    }

    const handleScheduleAppointment = (hospital: Hospital) => {
        setSelectedHospital(hospital);
        setCurrentPage('scheduleAppointment');
    }
    
    const handleConfirmAppointment = (hospital: Hospital, type: 'Video Call' | 'Phone Call' | 'Chat', doctor: Doctor) => {
        const appointmentDetails = { hospital, doctor, type };
        setConfirmedAppointment(appointmentDetails);
        if (type === 'Phone Call') {
            setCurrentPage('phoneCall');
        } else if (type === 'Chat') {
             setSelectedDoctor(doctor);
             setCurrentPage('liveDoctorChat');
        }
    };

    const handleSelectDoctor = (doctor: Doctor) => {
        if (doctor.status === 'Online') {
            setSelectedDoctor(doctor);
            setCurrentPage('liveDoctorChat');
        } else {
            alert(`Dr. ${doctor.name} is currently ${doctor.status}. Please select an available doctor.`);
        }
    };


    const navigate = (page: string) => {
        setShowPremiumModal(false); // Close modal on any navigation
        setCurrentPage(page);
    }

    const renderPage = () => {
        switch (currentPage) {
            case 'scan':
                return <ScanPage onAnalysisComplete={handleAnalysisComplete} onNavigate={navigate} />;
            case 'result':
                return analysisResult 
                    ? <ResultPage result={analysisResult} onSetAlarm={handleSetAlarm} language={userProfile.language} /> 
                    : <div className="p-6 text-center">No results to display. <button onClick={() => navigate('scan')} className="text-secondary hover:underline">Scan a document</button>.</div>;
            case 'profile':
                return <ProfilePage userProfile={userProfile} setUserProfile={setUserProfile} onNavigate={navigate} />;
            case 'alarms':
                return <AlarmsPage alarms={alarms} setAlarms={setAlarms} newAlarmMed={newAlarmMed} clearNewAlarmMed={clearNewAlarmMed} medsForAlarm={medsForAlarm} />;
            case 'emergency':
                return <EmergencyPage userProfile={userProfile} />;
            case 'hospitals':
                return <HospitalsPage userProfile={userProfile} onSchedule={handleScheduleAppointment} onShowPremiumModal={() => setShowPremiumModal(true)} />;
            case 'doctorChat':
                return <DoctorChatPage userProfile={userProfile} onNavigate={navigate} />;
            case 'subscriptions':
                return <SubscriptionsPage onSubscribe={handleSubscribe} />;
            case 'scheduleAppointment':
                return selectedHospital ? <ScheduleAppointmentPage hospital={selectedHospital} doctors={doctors} onConfirmAppointment={handleConfirmAppointment} /> : <div className="p-6 text-center">Please select a hospital first.</div>;
            case 'subscriptionSuccess':
                return <SubscriptionSuccessPage onNavigate={navigate} />;
            case 'doctorSelection':
                return <DoctorSelectionPage doctors={doctors} onSelectDoctor={handleSelectDoctor} />;
            case 'liveDoctorChat':
                return selectedDoctor ? <LiveDoctorChatPage userProfile={userProfile} doctor={selectedDoctor} /> : <div className="p-6 text-center">Please select a doctor first.</div>;
            case 'personalizedSuggestions':
                return <PersonalizedSuggestionsPage userProfile={userProfile} />;
            case 'zoomConnecting':
                return <ZoomConnectingPage onConnected={() => navigate('videoCall')} />;
            case 'videoCall':
                return confirmedAppointment ? <VideoCallPage doctor={confirmedAppointment.doctor} onEndCall={() => navigate('dashboard')} /> : <div className="p-w-6 text-center">No appointment found for video call.</div>;
             case 'phoneCall':
                return confirmedAppointment ? <PhoneCallPage doctor={confirmedAppointment.doctor} onEndCall={() => navigate('dashboard')} /> : <div className="p-6 text-center">No appointment found for phone call.</div>;
            case 'dashboard':
            default:
                return <Dashboard onNavigate={navigate} userProfile={userProfile} />;
        }
    };

    return (
        <div className="min-h-screen bg-light font-sans">
            <Header onNavigate={navigate} setLanguage={(lang) => setUserProfile({...userProfile, language: lang})} currentLanguage={userProfile.language} currentPage={currentPage} />
            <main className="container mx-auto">
                {renderPage()}
            </main>
            {showPremiumModal && <PremiumModal onNavigate={navigate} onClose={() => setShowPremiumModal(false)} />}
        </div>
    );
}
