
import React, { createContext, useState, useContext, useCallback, useEffect } from 'react';
import { Task, SocialPlatform, EngagementType, TransactionType } from './types';
import { useAuth } from './AuthContext';
import { useCommunity } from './CommunityContext';
import { PLATFORM_ENGAGEMENTS, SOCIAL_PLATFORMS } from '../constants';
import { getConfig } from '../pages/services/configService';
import { getTasksFromFile, saveTasksToFile, getCompletedTasksFromFile, saveCompletedTasksToFile } from '../pages/services/fileDatabaseService';


interface TaskContextType {
  tasks: Task[];
  userTasks: Task[];
  createTask: (platform: SocialPlatform, engagementType: EngagementType, url: string, quantity: number) => string | null;
  completeTask: (taskId: string) => { success: boolean; bonus: number };
  getCompletedTaskIds: () => string[];
  boostTask: (taskId: string) => void;
  // Developer functions
  getAllTasks: () => Task[];
  createFakeTasks: (count: number) => void;
  deleteTaskForAdmin: (taskId: string) => void;
  deleteAllTasksForAdmin: (taskIds: string[]) => void;
}

const TaskContext = createContext<TaskContextType | null>(null);

export const TaskProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, updateCoinsBy, updateUserStreak, addXp, incrementTasksCompleted } = useAuth();
  const { incrementCommunityProgress } = useCommunity();
  
  const [tasks, setTasks] = useState<Task[]>(getTasksFromFile);

  useEffect(() => {
    saveTasksToFile(tasks);
  }, [tasks]);

  const userTasks = tasks.filter(task => task.creatorId === user?.id);

  const getCompletedTaskIds = useCallback(() => {
    if (!user) return [];
    return getCompletedTasksFromFile(user.id);
  }, [user]);

  const createTask = useCallback((platform: SocialPlatform, engagementType: EngagementType, url: string, quantity: number): string | null => {
    if (!user) return "Pengguna belum masuk";
    
    const { coinRewards, platformFee } = getConfig();
    const rewardPerAction = coinRewards[engagementType];
    const costPerAction = Math.ceil(rewardPerAction * (1 + platformFee));
    const totalCost = costPerAction * quantity;

    if (user.coins < totalCost) {
      return "Koin tidak cukup!";
    }

    const newTask: Task = {
      id: `task_${new Date().getTime()}`,
      creatorId: user.id,
      creatorUsername: user.username,
      creatorBadge: user.equippedBadge,
      creatorAvatarId: user.avatarId,
      platform,
      engagementType,
      url,
      quantity,
      completed: 0,
      reward: rewardPerAction,
      totalCost,
    };

    setTasks(prevTasks => [newTask, ...prevTasks]);
    updateCoinsBy(-totalCost, TransactionType.TASK_CREATION, `Buat tugas ${engagementType} untuk ${platform}`);
    return null; // Success
  }, [user, updateCoinsBy]);

  const completeTask = useCallback((taskId: string): { success: boolean; bonus: number } => {
    if (!user) return { success: false, bonus: 0 };

    const taskIndex = tasks.findIndex(t => t.id === taskId);
    if (taskIndex === -1) return { success: false, bonus: 0 };
    
    const taskToComplete = tasks[taskIndex];
    if (taskToComplete.creatorId === user.id) return { success: false, bonus: 0 };

    const completedIds = getCompletedTaskIds();
    if (completedIds.includes(taskId)) return { success: false, bonus: 0 };

    const streakBonus = updateUserStreak();
    
    updateCoinsBy(taskToComplete.reward, TransactionType.TASK_COMPLETION, `Selesaikan tugas ${taskToComplete.engagementType}`);
    
    // Grant XP for completing the task
    const xpGained = Math.ceil(taskToComplete.reward / 4); // 25% of coin reward as XP
    addXp(xpGained);
    incrementTasksCompleted();

    saveCompletedTasksToFile(user.id, [...completedIds, taskId]);
    
    incrementCommunityProgress();

    setTasks(prevTasks => {
        const newTasks = [...prevTasks];
        const taskToUpdate = { ...newTasks[taskIndex] }; // Create a new object
        taskToUpdate.completed += 1;
        newTasks[taskIndex] = taskToUpdate;
        return newTasks;
    });

    return { success: true, bonus: streakBonus };
  }, [user, tasks, updateCoinsBy, getCompletedTaskIds, updateUserStreak, incrementCommunityProgress, addXp, incrementTasksCompleted]);
  
  const boostTask = useCallback((taskId: string) => {
    setTasks(currentTasks => {
        const taskIndex = currentTasks.findIndex(t => t.id === taskId);
        if (taskIndex === -1) return currentTasks;
        
        const newTasks = [...currentTasks];
        const taskToBoost = { ...newTasks[taskIndex] };
        
        const oneHourFromNow = new Date(Date.now() + 60 * 60 * 1000).toISOString();
        taskToBoost.boostedUntil = oneHourFromNow;
        
        newTasks[taskIndex] = taskToBoost;
        return newTasks;
    });
  }, []);

  // --- Admin Functions ---
  const getAllTasks = useCallback(() => {
    return tasks;
  }, [tasks]);

  const deleteTaskForAdmin = useCallback((taskId: string) => {
    if(user?.role !== 'developer') return;
    setTasks(prev => prev.filter(t => t.id !== taskId));
  }, [user]);

  const deleteAllTasksForAdmin = useCallback((taskIds: string[]) => {
    if (user?.role !== 'developer') return;
    setTasks(prev => prev.filter(t => !taskIds.includes(t.id)));
  }, [user]);

  const createFakeTasks = useCallback((count: number) => {
    if (user?.role !== 'developer') return;
    
    const { coinRewards, platformFee } = getConfig();
    const fakeUsernames = ['SultanSosmed', 'RatuKonten', 'EngageMaster', 'ViralVibes', 'ProPlayer'];
    const fakeBadges = ['👑', '💖', '✔️', null];
    const newFakeTasks: Task[] = [];
    
    for (let i = 0; i < count; i++) {
        const platform = SOCIAL_PLATFORMS[Math.floor(Math.random() * SOCIAL_PLATFORMS.length)];
        const availableEngagements = PLATFORM_ENGAGEMENTS[platform];
        const engagementType = availableEngagements[Math.floor(Math.random() * availableEngagements.length)];
        const quantity = Math.floor(Math.random() * 91) + 10; // 10-100
        const completed = Math.floor(Math.random() * quantity);
        const reward = coinRewards[engagementType];
        const totalCost = Math.ceil(reward * (1 + platformFee)) * quantity;
        
        const newTask: Task = {
            id: `fake_task_${new Date().getTime()}_${i}`,
            creatorId: `fake_user_${i}`,
            creatorUsername: fakeUsernames[Math.floor(Math.random() * fakeUsernames.length)],
            creatorBadge: fakeBadges[Math.floor(Math.random() * fakeBadges.length)],
            creatorAvatarId: `avatar_${(Math.floor(Math.random() * 6) + 1)}`,
            platform,
            engagementType,
            url: `https://www.${platform.toLowerCase()}.com/fakelink${i}`,
            quantity,
            completed,
            reward,
            totalCost,
            boostedUntil: Math.random() > 0.8 ? new Date(Date.now() + 1800000).toISOString() : undefined,
        };
        newFakeTasks.push(newTask);
    }
    setTasks(prev => [...newFakeTasks, ...prev]);
  }, [user]);

  const availableTasksForUser = tasks.filter(t => {
      if (!user) return true;
      if (user.role === 'developer') return true; // Dev sees all
      if (t.creatorId === user.id) return false; // Hide user's own tasks
      if (t.completed >= t.quantity) return false; // Hide completed tasks
      if (getCompletedTaskIds().includes(t.id)) return false; // Hide tasks already done by user
      return true;
  });

  return (
    <TaskContext.Provider value={{ tasks: availableTasksForUser, userTasks, createTask, completeTask, getCompletedTaskIds, boostTask, getAllTasks, createFakeTasks, deleteTaskForAdmin, deleteAllTasksForAdmin }}>
      {children}
    </TaskContext.Provider>
  );
};

export const useTasks = (): TaskContextType => {
  const context = useContext(TaskContext);
  if (!context) {
    throw new Error('useTasks must be used within a TaskProvider');
  }
  return context;
};