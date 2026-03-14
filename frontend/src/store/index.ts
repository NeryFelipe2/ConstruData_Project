import { create } from 'zustand';
import { ProjectState, createProjectStore } from './projectStore';

export const useProjectStore = create<ProjectState>(createProjectStore);
export type { ProjectState };
