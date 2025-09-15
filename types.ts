export interface Medication {
  name: string;
  dosage: string;
  frequency: string;
}

export interface AnalysisResult {
  summary: string;
  condition: string;
  medications: Medication[];
  tips: string[];
}

export type SubscriptionTier = 'Free' | 'Basic' | 'Standard' | 'Premium';

export interface UserProfile {
  name: string;
  mobileNumber: string;
  bloodType: string;
  location: string;
  subscriptionTier: SubscriptionTier;
  language: string;
}

export interface Hospital {
    name: string;
    address: string;
    phone: string;
}

export interface Alarm {
    id: number;
    medicationName: string;
    time: string;
}

export interface ChatMessage {
    role: 'user' | 'model';
    text: string;
}

export interface Doctor {
  id: number;
  name: string;
  specialty: string;
  status: 'Online' | 'Offline' | 'Busy';
  avatarUrl: string;
}