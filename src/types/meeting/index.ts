import { Timestamp } from 'firebase/firestore';

import { MidweekMeetingSection } from '@/src/types/midweek-meeting';
import {
  MeetingProgramSection,
  MeetingPublicationStatus,
} from '@/src/types/meeting/program';

export type MeetingCategory = 'general' | 'midweek' | 'weekend';
export type MeetingCleaningAssignmentMode = 'none' | 'selected' | 'all';
export type MeetingType =
  | 'internal'
  | 'external'
  | 'review'
  | 'training'
  | 'midweek'
  | 'weekend';

export interface Meeting {
  id: string;
  congregationId?: string;
  meetingCategory?: MeetingCategory;
  title: string;
  description?: string;
  type: MeetingType;
  publicationStatus?: MeetingPublicationStatus;
  weekLabel?: string;
  bibleReading?: string;
  startDate: Timestamp;
  endDate: Timestamp;
  meetingDate?: Timestamp;
  publishedAt?: Timestamp;
  location?: string;
  meetingUrl?: string;
  zoomMeetingId?: string;
  zoomPasscode?: string;
  organizerUid: string;
  organizerName: string;
  attendees: string[];
  attendeeNames?: string[];
  assignedUserIds?: string[];
  cleaningAssignmentMode?: MeetingCleaningAssignmentMode;
  cleaningGroupIds?: string[];
  cleaningGroupNames?: string[];
  searchableText?: string;
  notes?: string;
  openingSong?: string;
  openingPrayer?: string;
  middleSong?: string;
  closingSong?: string;
  closingPrayer?: string;
  chairman?: string;
  chairmanUserId?: string;
  sections?: MeetingProgramSection[];
  midweekSections?: MidweekMeetingSection[];
  createdBy?: string;
  updatedBy?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  cleaningSyncPending?: boolean;
}

export interface CreateMeetingDTO {
  title: string;
  description?: string;
  type: MeetingType;
  meetingCategory?: MeetingCategory;
  publicationStatus?: MeetingPublicationStatus;
  weekLabel?: string;
  bibleReading?: string;
  startDate: Timestamp;
  endDate: Timestamp;
  meetingDate?: Timestamp;
  publishedAt?: Timestamp;
  location?: string;
  meetingUrl?: string;
  zoomMeetingId?: string;
  zoomPasscode?: string;
  attendees: string[];
  attendeeNames?: string[];
  assignedUserIds?: string[];
  cleaningAssignmentMode?: MeetingCleaningAssignmentMode;
  cleaningGroupIds?: string[];
  cleaningGroupNames?: string[];
  searchableText?: string;
  notes?: string;
  openingSong?: string;
  openingPrayer?: string;
  middleSong?: string;
  closingSong?: string;
  closingPrayer?: string;
  chairman?: string;
  chairmanUserId?: string;
  sections?: MeetingProgramSection[];
  midweekSections?: MidweekMeetingSection[];
  createdBy?: string;
  updatedBy?: string;
}

export interface UpdateMeetingDTO {
  title?: string;
  description?: string;
  type?: MeetingType;
  meetingCategory?: MeetingCategory;
  publicationStatus?: MeetingPublicationStatus;
  weekLabel?: string;
  bibleReading?: string;
  startDate?: Timestamp;
  endDate?: Timestamp;
  meetingDate?: Timestamp;
  publishedAt?: Timestamp;
  location?: string;
  meetingUrl?: string;
  zoomMeetingId?: string;
  zoomPasscode?: string;
  attendees?: string[];
  attendeeNames?: string[];
  assignedUserIds?: string[];
  cleaningAssignmentMode?: MeetingCleaningAssignmentMode;
  cleaningGroupIds?: string[];
  cleaningGroupNames?: string[];
  searchableText?: string;
  notes?: string;
  openingSong?: string;
  openingPrayer?: string;
  middleSong?: string;
  closingSong?: string;
  closingPrayer?: string;
  chairman?: string;
  chairmanUserId?: string;
  sections?: MeetingProgramSection[];
  midweekSections?: MidweekMeetingSection[];
  createdBy?: string;
  updatedBy?: string;
}

export * from '@/src/types/meeting/display-state';
