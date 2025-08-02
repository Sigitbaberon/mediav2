
import React, { createContext, useState, useContext, useEffect, useCallback } from 'react';
import { User, Transaction, TransactionType, ShopItem } from './types';
import { SHOP_ITEMS, TRANSACTION_FEE_PERCENTAGE } from '../constants';
import {
    getUsersFromFile,
    saveUsersToFile,
    getTransactionsFromFile,
    addTransactionToFile,
    deleteAllCompletedTasksForUserFromFile,
    deleteAllTransactionsForUserFromFile
} from '../pages/services/fileDatabaseService';


// Constants for localStorage keys
const CURRENT_USER_USERNAME_KEY = 'raxnet-current-user-username';

export interface Notification {
  id: number;
  message: string;
  type: 'levelUp' | 'success' | 'error' | 'info';
  bonus?: number;
}

interface AuthContextType {
  user: User | null;
  notification: Notification | null;
  transactions: Transaction[];
  login: (username: string, password?: string, referralCode?: string) => Promise<string | null>;
  logout: () => void;
  updateCoinsBy: (delta: number, type: TransactionType, description: string) => void;
  updateUserStreak: () => number; // Returns coin bonus
  completeMainTask: (taskId: string, reward: number) => void;
  addXp: (amount: number) => void;
  clearNotification: () => void;
  showNotification: (message: string, type: Notification['type'], bonus?: number) => void;
  addTransaction: (type: TransactionType, description: string, amount: number, forUserId?: string) => void;
  incrementTasksCompleted: () => void;
  purchaseShopItem: (itemId: string) => string | null;
  equipBadge: (badgeId: string | null) => void;
  equipBanner: (bannerId: string | null) => void;
  transferCoins: (recipientUsername: string, amount: number) => string | null;
  consumeInventoryItem: (itemId: string) => void;
  updateUserProfile: (updatedData: { username?: string, password?: string, avatarId?: string }) => Promise<string | null>;
  // User lookup function
  getUserByUsername: (username: string) => User | undefined;
  // Developer functions
  getAllUsers: () => User[];
  updateUserForAdmin: (originalUsername: string, updatedUserData: User) => string | null;
  deleteUserForAdmin: (username: string) => void;
  deleteAllUsersForAdmin: (usernames: string[]) => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [notification, setNotification] = useState<Notification | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);

  // On initial app load, check for a logged-in user session.
  useEffect(() => {
    const currentUsername = localStorage.getItem(CURRENT_USER_USERNAME_KEY);
    if (currentUsername) {
      const users = getUsersFromFile();
      const sessionUser = users[currentUsername];
      if (sessionUser) {
        // Data validation for users created before new features
        if (typeof sessionUser.dailyStreak === 'undefined') sessionUser.dailyStreak = 0;
        if (typeof sessionUser.lastCompletionDate === 'undefined') sessionUser.lastCompletionDate = '';
        if (typeof sessionUser.completedMainTasks === 'undefined') sessionUser.completedMainTasks = [];
        if (typeof sessionUser.role === 'undefined') sessionUser.role = 'user';
        if (typeof sessionUser.level === 'undefined') sessionUser.level = 1;
        if (typeof sessionUser.xp === 'undefined') sessionUser.xp = 0;
        if (typeof sessionUser.referralCode === 'undefined') sessionUser.referralCode = sessionUser.username.toUpperCase() + new Date().getTime().toString(36).slice(-4);
        if (typeof sessionUser.tasksCompleted === 'undefined') sessionUser.tasksCompleted = 0;
        if (typeof sessionUser.inventory === 'undefined') sessionUser.inventory = [];
        if (typeof sessionUser.equippedBadge === 'undefined') sessionUser.equippedBadge = null;
        if (typeof sessionUser.avatarId === 'undefined') sessionUser.avatarId = 'avatar_1';
        if (typeof sessionUser.equippedBannerId === 'undefined') sessionUser.equippedBannerId = null;
        setUser(sessionUser);
      } else {
        localStorage.removeItem(CURRENT_USER_USERNAME_KEY);
      }
    }
  }, []);

  // Effect to load transactions for the current user
  useEffect(() => {
    if (user) {
        setTransactions(getTransactionsFromFile(user.id));
    } else {
        setTransactions([]);
    }
  }, [user]);
  
  const showNotification = useCallback((message: string, type: Notification['type'], bonus?: number) => {
    setNotification({ id: Date.now(), message, type, bonus });
  }, []);

  const clearNotification = useCallback(() => setNotification(null), []);

  const updateUserStateAndStorage = useCallback((updatedUser: User) => {
    const users = getUsersFromFile();
    users[updatedUser.username] = updatedUser;
    saveUsersToFile(users);
    setUser(updatedUser);
  }, []);

  const addTransaction = useCallback((type: TransactionType, description: string, amount: number, forUserId?: string) => {
    const targetUserId = forUserId || (user ? user.id : null);
    if (!targetUserId) return;

    const newTransaction: Transaction = {
        id: `txn_${new Date().getTime()}`,
        userId: targetUserId,
        type,
        description,
        amount,
        timestamp: new Date().toISOString(),
    };
    
    addTransactionToFile(newTransaction);

    if (targetUserId === user?.id) {
        setTransactions(currentTxs => [newTransaction, ...currentTxs]);
    }
  }, [user]);

  const addXp = useCallback((amount: number) => {
    setUser(currentUser => {
        if (!currentUser) return null;
        
        let newXp = currentUser.xp + amount;
        let newLevel = currentUser.level;
        let xpForNextLevel = newLevel * 150;
        let levelUpBonus = 0;
  
        if(newXp >= xpForNextLevel && newLevel < 99) { // Cap level at 99
            newLevel += 1;
            newXp -= xpForNextLevel;
            levelUpBonus = newLevel * 100;
            showNotification(`Anda naik ke Level ${newLevel}!`, 'levelUp', levelUpBonus);
            addTransaction(TransactionType.LEVEL_UP_BONUS, `Bonus mencapai Level ${newLevel}`, levelUpBonus);
        }
        
        const updatedUser: User = {
            ...currentUser,
            level: newLevel,
            xp: newXp,
            coins: currentUser.coins + levelUpBonus,
        };
        
        updateUserStateAndStorage(updatedUser);
        return updatedUser;
    });
  }, [updateUserStateAndStorage, showNotification, addTransaction]);
  
  const updateCoinsBy = useCallback((delta: number, type: TransactionType, description: string) => {
      setUser(currentUser => {
          if (!currentUser) return null;
          const updatedUser = { ...currentUser, coins: currentUser.coins + delta };
          updateUserStateAndStorage(updatedUser);
          addTransaction(type, description, delta);
          return updatedUser;
      });
  }, [updateUserStateAndStorage, addTransaction]);

  const login = async (username: string, password?: string, referralCode?: string): Promise<string | null> => {
    const users = getUsersFromFile();
    let userToLogin = users[username];

    if (username === 'Sigit' && password === 'Setiadi') {
        userToLogin = users['Sigit'] || {
            id: 'user_sigit',
            username: 'Sigit',
            password: 'Setiadi',
            role: 'developer',
            coins: 999999,
            dailyStreak: 99,
            level: 99,
            xp: 0,
            lastCompletionDate: '',
            completedMainTasks: [],
            referralCode: 'DEV001',
            tasksCompleted: 999,
            inventory: [],
            equippedBadge: '👑',
            avatarId: 'avatar_dev',
            equippedBannerId: 'banner_galaxy',
        };
        if (!users['Sigit']) {
           users['Sigit'] = userToLogin;
        }
    } else if (userToLogin) {
        if (!userToLogin.password) {
            if (!password) return "Pengguna lama harus mengatur kata sandi.";
            userToLogin.password = password;
        } else if (userToLogin.password !== password) {
            return "Kata sandi salah.";
        }
    } else {
        if (!password) return "Pendaftaran memerlukan kata sandi.";
        userToLogin = { 
            id: `user_${new Date().getTime()}`,
            username, 
            password,
            role: 'user',
            coins: 1000,
            dailyStreak: 0,
            lastCompletionDate: '',
            completedMainTasks: [],
            level: 1,
            xp: 0,
            referralCode: username.toUpperCase() + new Date().getTime().toString(36).slice(-4),
            tasksCompleted: 0,
            inventory: [],
            equippedBadge: null,
            avatarId: `avatar_${(Math.floor(Math.random() * 6) + 1)}`,
            equippedBannerId: null,
        };
        
        if (referralCode) {
            const trimmedCode = referralCode.trim();
            const referrer = Object.values(users).find(u => u.referralCode === trimmedCode);
            if (referrer && referrer.id !== userToLogin.id) {
                const newUserBonus = 250;
                userToLogin.coins += newUserBonus;
                userToLogin.referredBy = referrer.id;
                addTransaction(TransactionType.REFERRAL_BONUS, `Bonus pendaftaran dari ${referrer.username}`, newUserBonus, userToLogin.id);
                
                const referrerBonus = 500;
                referrer.coins += referrerBonus;
                users[referrer.username] = referrer;
                addTransaction(TransactionType.REFERRAL_BONUS, `Bonus referral dari ${username}`, referrerBonus, referrer.id);
            }
        }
    }
    
    // Data validation for older accounts
    if (typeof userToLogin.role === 'undefined') userToLogin.role = 'user';
    if (typeof userToLogin.level === 'undefined') userToLogin.level = 1;
    if (typeof userToLogin.xp === 'undefined') userToLogin.xp = 0;
    if (typeof userToLogin.referralCode === 'undefined') userToLogin.referralCode = userToLogin.username.toUpperCase() + new Date().getTime().toString(36).slice(-4);
    if (typeof userToLogin.tasksCompleted === 'undefined') userToLogin.tasksCompleted = 0;
    if (typeof userToLogin.inventory === 'undefined') userToLogin.inventory = [];
    if (typeof userToLogin.equippedBadge === 'undefined') userToLogin.equippedBadge = null;
    if (typeof userToLogin.avatarId === 'undefined') userToLogin.avatarId = 'avatar_1';
    if (typeof userToLogin.equippedBannerId === 'undefined') userToLogin.equippedBannerId = null;
    
    users[username] = userToLogin;
    saveUsersToFile(users);
    localStorage.setItem(CURRENT_USER_USERNAME_KEY, username);
    setUser(userToLogin);
    return null;
  };

  const logout = () => {
    localStorage.removeItem(CURRENT_USER_USERNAME_KEY);
    setUser(null);
  };

  const updateUserStreak = useCallback(() => {
    let coinBonus = 0;
    setUser(currentUser => {
        if (!currentUser) return null;

        const today = new Date().toDateString();
        if (currentUser.lastCompletionDate === today) return currentUser;

        const yesterday = new Date(Date.now() - 86400000).toDateString();
        let newStreak = currentUser.dailyStreak ?? 0;

        if (currentUser.lastCompletionDate === yesterday) newStreak += 1;
        else newStreak = 1;

        if (newStreak >= 7) coinBonus = 50;
        else if (newStreak >= 3) coinBonus = 20;
        
        if (coinBonus > 0) {
            const updatedUser: User = { ...currentUser, dailyStreak: newStreak, lastCompletionDate: today, coins: currentUser.coins + coinBonus };
            updateUserStateAndStorage(updatedUser);
            showNotification(`Bonus rentetan harian!`, 'success', coinBonus);
            addTransaction(TransactionType.STREAK_BONUS, `Bonus rentetan ${newStreak} hari`, coinBonus);
            return updatedUser;
        } else {
             const updatedUser: User = { ...currentUser, dailyStreak: newStreak, lastCompletionDate: today };
             updateUserStateAndStorage(updatedUser);
             return updatedUser;
        }
    });
    return coinBonus;
  }, [updateUserStateAndStorage, showNotification, addTransaction]);
  
  const completeMainTask = useCallback((taskId: string, reward: number) => {
    if (!user || user.completedMainTasks?.includes(taskId)) return;

    setUser(currentUser => {
        if (!currentUser) return null;
        const updatedUser = { 
            ...currentUser, 
            coins: currentUser.coins + reward, 
            completedMainTasks: [...(currentUser.completedMainTasks || []), taskId] 
        };
        updateUserStateAndStorage(updatedUser);
        addTransaction(TransactionType.MAIN_TASK_BONUS, `Bonus dari misi utama`, reward);
        addXp(Math.round(reward / 2));
        showNotification(`Misi Utama Selesai!`, 'success', reward);
        return updatedUser;
    });
  }, [user, addXp, updateUserStateAndStorage, showNotification, addTransaction]);

  const incrementTasksCompleted = useCallback(() => {
    setUser(currentUser => {
        if (!currentUser) return null;
        const updatedUser = { ...currentUser, tasksCompleted: (currentUser.tasksCompleted || 0) + 1 };
        updateUserStateAndStorage(updatedUser);
        return updatedUser;
    });
  }, [updateUserStateAndStorage]);
  
  const purchaseShopItem = useCallback((itemId: string): string | null => {
    if (!user) return "Anda harus login untuk membeli.";
    
    const item = SHOP_ITEMS.find(i => i.id === itemId);
    if (!item) return "Item tidak ditemukan.";
    
    if (user.coins < item.price) return "Koin Anda tidak cukup.";
    
    if(item.type !== 'boost' && user.inventory.some(invItem => invItem.id === itemId)) {
        return "Anda sudah memiliki item ini."
    }

    const updatedUser: User = {
        ...user,
        coins: user.coins - item.price,
        inventory: [...user.inventory, item]
    };
    
    updateUserStateAndStorage(updatedUser);
    addTransaction(TransactionType.SHOP_PURCHASE, `Membeli ${item.name}`, -item.price);
    showNotification(`${item.name} berhasil dibeli!`, 'success');
    
    return null;
  }, [user, updateUserStateAndStorage, addTransaction, showNotification]);

  const equipBadge = useCallback((badgeIcon: string | null) => {
    if (!user) return;
    
    const updatedUser: User = {
        ...user,
        equippedBadge: badgeIcon
    };
    updateUserStateAndStorage(updatedUser);
  }, [user, updateUserStateAndStorage]);

  const equipBanner = useCallback((bannerId: string | null) => {
    if (!user) return;
    
    const updatedUser: User = {
        ...user,
        equippedBannerId: bannerId
    };
    updateUserStateAndStorage(updatedUser);
  }, [user, updateUserStateAndStorage]);

  const transferCoins = useCallback((recipientUsername: string, amount: number): string | null => {
      if (!user) return "Anda harus login.";
      if (user.username === recipientUsername) return "Anda tidak bisa mengirim koin ke diri sendiri.";
      if (amount <= 0) return "Jumlah harus lebih dari nol.";

      const users = getUsersFromFile();
      const recipient = users[recipientUsername];

      if (!recipient) return "Pengguna penerima tidak ditemukan.";
      
      const fee = Math.ceil(amount * TRANSACTION_FEE_PERCENTAGE);
      const totalDebit = amount + fee;

      if (user.coins < totalDebit) return "Koin Anda tidak cukup untuk transfer dan biaya.";

      // Update sender
      const updatedSender: User = { ...user, coins: user.coins - totalDebit };
      users[user.username] = updatedSender;

      // Update recipient
      const updatedRecipient: User = { ...recipient, coins: recipient.coins + amount };
      users[recipientUsername] = updatedRecipient;
      
      saveUsersToFile(users);
      
      // Update current user state
      setUser(updatedSender);
      
      // Add transactions
      addTransaction(TransactionType.USER_TRANSFER_SEND, `Transfer ke ${recipientUsername}`, -amount);
      addTransaction(TransactionType.USER_TRANSFER_SEND, `Biaya transfer`, -fee);
      addTransaction(TransactionType.USER_TRANSFER_RECEIVE, `Transfer dari ${user.username}`, amount, recipient.id);

      showNotification(`Berhasil mentransfer ${amount} koin ke ${recipientUsername}`, 'success');
      return null;
  }, [user, addTransaction, showNotification]);

  const consumeInventoryItem = useCallback((itemId: string) => {
    setUser(currentUser => {
        if (!currentUser) return null;
        const itemIndex = currentUser.inventory.findIndex(item => item.id === itemId);
        if (itemIndex === -1) return currentUser;

        const newInventory = [...currentUser.inventory];
        newInventory.splice(itemIndex, 1);
        
        const updatedUser = { ...currentUser, inventory: newInventory };
        updateUserStateAndStorage(updatedUser);
        showNotification('Item berhasil digunakan!', 'success');
        return updatedUser;
    });
  }, [updateUserStateAndStorage, showNotification]);

  const updateUserProfile = useCallback(async (updatedData: { username?: string, password?: string, avatarId?: string }): Promise<string | null> => {
    if (!user) return "Pengguna tidak ditemukan.";
    
    const users = getUsersFromFile();
    let updatedUser = { ...user };
    const originalUsername = user.username;

    // Handle username change
    if (updatedData.username && updatedData.username !== originalUsername) {
        if (users[updatedData.username]) {
            return "Nama pengguna sudah digunakan.";
        }
        updatedUser.username = updatedData.username;
    }
    
    // Handle password change
    if (updatedData.password) {
        updatedUser.password = updatedData.password;
    }
    
    // Handle avatar change
    if (updatedData.avatarId) {
        updatedUser.avatarId = updatedData.avatarId;
    }

    // Update the database
    delete users[originalUsername];
    users[updatedUser.username] = updatedUser;
    saveUsersToFile(users);

    // Update the session
    localStorage.setItem(CURRENT_USER_USERNAME_KEY, updatedUser.username);
    setUser(updatedUser);
    
    showNotification('Profil berhasil diperbarui!', 'success');
    return null;
  }, [user, showNotification]);

  const getUserByUsername = useCallback((username: string): User | undefined => {
      const users = getUsersFromFile();
      return users[username];
  }, []);

  // --- Admin Functions ---
  const getAllUsers = useCallback(() => {
    if (user?.role !== 'developer') return [];
    return Object.values(getUsersFromFile());
  }, [user]);

  const updateUserForAdmin = useCallback((originalUsername: string, updatedUserData: User) => {
    if (user?.role !== 'developer') return "Hanya developer yang bisa mengubah data.";
    const users = getUsersFromFile();
    
    const originalUser = users[originalUsername];
    if (!originalUser) return `Pengguna dengan nama ${originalUsername} tidak ditemukan.`;

    if (originalUsername !== updatedUserData.username && users[updatedUserData.username]) {
        return `Username ${updatedUserData.username} sudah digunakan.`;
    }
    
    const coinDifference = updatedUserData.coins - originalUser.coins;
    if (coinDifference !== 0) {
        addTransaction(TransactionType.ADMIN_ADJUSTMENT, `Admin mengubah koin`, coinDifference, originalUser.id);
    }

    if (originalUsername !== updatedUserData.username) {
        delete users[originalUsername];
    }

    users[updatedUserData.username] = updatedUserData;
    saveUsersToFile(users);
    
    if (user.username === originalUsername && originalUsername !== updatedUserData.username) {
        localStorage.setItem(CURRENT_USER_USERNAME_KEY, updatedUserData.username);
        setUser(updatedUserData);
    }
    
    return null;
  }, [user, addTransaction]);

  const deleteUserForAdmin = useCallback((username: string) => {
    if (user?.role !== 'developer' || user.username === username) return;
    const users = getUsersFromFile();
    const userToDelete = users[username];

    if (userToDelete) {
        deleteAllCompletedTasksForUserFromFile(userToDelete.id);
        deleteAllTransactionsForUserFromFile(userToDelete.id);
        delete users[username];
        saveUsersToFile(users);
    }
  }, [user]);
  
  const deleteAllUsersForAdmin = useCallback((usernames: string[]) => {
    if (user?.role !== 'developer') return;
    const users = getUsersFromFile();
    
    usernames.forEach(username => {
        if (user.username !== username && users[username]) {
            const userToDelete = users[username];
            deleteAllCompletedTasksForUserFromFile(userToDelete.id);
            deleteAllTransactionsForUserFromFile(userToDelete.id);
            delete users[username];
        }
    });

    saveUsersToFile(users);
  }, [user]);


  return (
    <AuthContext.Provider value={{ user, notification, transactions, addTransaction, login, logout, updateCoinsBy, updateUserStreak, completeMainTask, addXp, clearNotification, showNotification, incrementTasksCompleted, purchaseShopItem, equipBadge, equipBanner, transferCoins, consumeInventoryItem, updateUserProfile, getUserByUsername, getAllUsers, updateUserForAdmin, deleteUserForAdmin, deleteAllUsersForAdmin }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};