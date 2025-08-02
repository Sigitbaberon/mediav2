
import React, { createContext, useState, useContext, useCallback, useEffect } from 'react';
import { CommunityGoal, CommunityRewardClaim, TransactionType } from './types';
import { useAuth } from './AuthContext';
import { getCommunityGoalFromFile, saveCommunityGoalToFile, getCommunityRewardClaimFromFile, saveCommunityRewardClaimToFile, resetCommunityGoalDataInFile } from '../pages/services/fileDatabaseService';

interface CommunityContextType {
  goal: CommunityGoal | null;
  isCompleted: boolean;
  isClaimed: boolean;
  incrementCommunityProgress: () => void;
  claimReward: () => void;
  donateToGoal: (amount: number) => void;
  // Admin functions
  setCommunityGoalForAdmin: (newGoal: CommunityGoal) => void;
  resetCommunityGoalForAdmin: () => void;
}

const CommunityContext = createContext<CommunityContextType | null>(null);

export const CommunityProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const { user, updateCoinsBy, showNotification } = useAuth();
    const [goal, setGoal] = useState<CommunityGoal | null>(null);
    const [claim, setClaim] = useState<CommunityRewardClaim | null>(null);

    useEffect(() => {
        setGoal(getCommunityGoalFromFile());
        setClaim(getCommunityRewardClaimFromFile());
    }, []);

    const isCompleted = goal ? goal.current >= goal.target : false;
    const isClaimed = isCompleted && user && claim ? claim.goalId === goal.id && claim.claimedBy.includes(user.id) : false;

    const incrementCommunityProgress = useCallback(() => {
        setGoal(currentGoal => {
            if (!currentGoal || currentGoal.current >= currentGoal.target) return currentGoal;

            const updatedGoal = { ...currentGoal, current: currentGoal.current + 1 };
            saveCommunityGoalToFile(updatedGoal);
            return updatedGoal;
        });
    }, []);

    const claimReward = useCallback(() => {
        if (!user || !goal || !isCompleted || isClaimed) return;

        updateCoinsBy(goal.reward, TransactionType.COMMUNITY_GOAL_REWARD, `Hadiah dari Misi: ${goal.title}`);

        const newClaim: CommunityRewardClaim = claim && claim.goalId === goal.id 
            ? { ...claim, claimedBy: [...claim.claimedBy, user.id] }
            : { goalId: goal.id, claimedBy: [user.id] };
        
        saveCommunityRewardClaimToFile(newClaim);
        setClaim(newClaim);
    }, [user, goal, isCompleted, isClaimed, updateCoinsBy, claim]);

    const donateToGoal = useCallback((amount: number) => {
        if (!user || !goal || user.coins < amount || amount <= 0 || isCompleted) {
            showNotification('Donasi gagal, periksa jumlah atau saldo koin Anda.', 'error');
            return;
        }

        updateCoinsBy(-amount, TransactionType.COMMUNITY_DONATION, `Donasi untuk Misi Komunitas`);
        
        const contribution = Math.ceil(amount * 0.5); // 1 coin = 0.5 progress

        setGoal(currentGoal => {
            if (!currentGoal) return null;

            // Update donations list
            const existingDonationIndex = currentGoal.donations.findIndex(d => d.userId === user.id);
            let newDonations = [...currentGoal.donations];

            if (existingDonationIndex > -1) {
                newDonations[existingDonationIndex].amount += amount;
            } else {
                newDonations.push({ userId: user.id, username: user.username, amount });
            }

            const updatedGoal = { 
                ...currentGoal, 
                current: currentGoal.current + contribution,
                donations: newDonations
            };

            saveCommunityGoalToFile(updatedGoal);
            return updatedGoal;
        });
        showNotification(`Terima kasih atas donasi ${amount} koin Anda!`, 'success')

    }, [user, goal, isCompleted, updateCoinsBy, showNotification]);
    
    // --- Admin Functions ---
    const setCommunityGoalForAdmin = useCallback((newGoal: CommunityGoal) => {
        if(user?.role !== 'developer') return;
        saveCommunityGoalToFile(newGoal);
        setGoal(newGoal);
    }, [user]);

    const resetCommunityGoalForAdmin = useCallback(() => {
        if(user?.role !== 'developer') return;
        const newGoal = resetCommunityGoalDataInFile();
        setGoal(newGoal);
        setClaim(null);
    }, [user]);

    return (
        <CommunityContext.Provider value={{ goal, isCompleted, isClaimed, incrementCommunityProgress, claimReward, donateToGoal, setCommunityGoalForAdmin, resetCommunityGoalForAdmin }}>
            {children}
        </CommunityContext.Provider>
    );
};


export const useCommunity = (): CommunityContextType => {
    const context = useContext(CommunityContext);
    if (!context) {
        throw new Error('useCommunity must be used within a CommunityProvider');
    }
    return context;
};
