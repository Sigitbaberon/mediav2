import { User, Task, Transaction, CommunityGoal, CommunityRewardClaim, SystemConfig, SocialPlatform, EngagementType } from '../../contexts/types';
import { DEFAULT_COIN_REWARDS, DEFAULT_PLATFORM_FEE } from '../../constants';

const DB_STORAGE_KEY = 'raxnet-file-database';

interface Database {
    users: Record<string, User>;
    tasks: Task[];
    transactions: Record<string, Transaction[]>;
    communityGoal: CommunityGoal | null;
    communityRewardClaim: CommunityRewardClaim | null;
    systemConfig: SystemConfig;
    completedTasks: Record<string, string[]>; // userId -> taskIds[]
}

const generateNewGoal = (): CommunityGoal => {
    const now = new Date();
    const deadline = new Date(now.setDate(now.getDate() + 7)); // 7-day deadline
    return {
        id: `goal_${new Date().getTime()}`,
        title: 'Misi Komunitas Mingguan',
        description: 'Selesaikan tugas bersama untuk mendapatkan hadiah besar!',
        target: 1000,
        current: 0,
        reward: 1000,
        deadline: deadline.toISOString(),
        donations: [],
    }
};

const getInitialTasks = (): Task[] => ([
    { id: 'task_1', creatorId: 'user_abc', creatorUsername: 'KreatorKeren', creatorBadge: '👑', creatorAvatarId: 'avatar_2', platform: SocialPlatform.YouTube, engagementType: EngagementType.Subscribe, url: 'https://youtube.com', reward: 50, quantity: 10, completed: 3, totalCost: 550, boostedUntil: new Date(Date.now() + 3600000).toISOString() },
    { id: 'task_2', creatorId: 'user_def', creatorUsername: 'BintangInsta', creatorBadge: null, creatorAvatarId: 'avatar_3', platform: SocialPlatform.Instagram, engagementType: EngagementType.Like, url: 'https://instagram.com', reward: 10, quantity: 20, completed: 15, totalCost: 220 },
]);

const getDefaultDatabase = (): Database => ({
    users: {},
    tasks: getInitialTasks(),
    transactions: {},
    communityGoal: generateNewGoal(),
    communityRewardClaim: null,
    systemConfig: {
        coinRewards: DEFAULT_COIN_REWARDS,
        platformFee: DEFAULT_PLATFORM_FEE,
    },
    completedTasks: {},
});

let db: Database | null = null;

const loadDatabase = (): Database => {
    if (db) {
        return db;
    }
    try {
        const storedDb = localStorage.getItem(DB_STORAGE_KEY);
        if (storedDb) {
            const parsedDb: Partial<Database> = JSON.parse(storedDb);
            // Merge with defaults to ensure no missing keys from older db versions
            db = {
                ...getDefaultDatabase(),
                ...parsedDb,
                systemConfig: {
                    ...getDefaultDatabase().systemConfig,
                    ...(parsedDb.systemConfig || {}),
                    coinRewards: {
                        ...getDefaultDatabase().systemConfig.coinRewards,
                        ...(parsedDb.systemConfig?.coinRewards || {})
                    }
                }
            };
            return db as Database;
        }
    } catch (error) {
        console.error("Failed to load database from localStorage, resetting.", error);
    }
    db = getDefaultDatabase();
    saveDatabase(db);
    return db;
};

const saveDatabase = (database: Database): void => {
    try {
        localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(database));
        db = database; // keep in-memory cache updated
    } catch (error) {
        console.error("Failed to save database to localStorage", error);
    }
};

// --- User "File" ---
export const getUsersFromFile = (): Record<string, User> => {
    return loadDatabase().users;
};
export const saveUsersToFile = (users: Record<string, User>): void => {
    const database = loadDatabase();
    database.users = users;
    saveDatabase(database);
};

// --- Task "File" ---
export const getTasksFromFile = (): Task[] => {
    return loadDatabase().tasks;
};
export const saveTasksToFile = (tasks: Task[]): void => {
    const database = loadDatabase();
    database.tasks = tasks;
    saveDatabase(database);
};

// --- Completed Tasks "File" ---
export const getCompletedTasksFromFile = (userId: string): string[] => {
    return loadDatabase().completedTasks[userId] || [];
};
export const saveCompletedTasksToFile = (userId: string, taskIds: string[]): void => {
    const database = loadDatabase();
    database.completedTasks[userId] = taskIds;
    saveDatabase(database);
};
export const deleteAllCompletedTasksForUserFromFile = (userId: string): void => {
    const database = loadDatabase();
    delete database.completedTasks[userId];
    saveDatabase(database);
};

// --- Transactions "File" ---
export const getTransactionsFromFile = (userId: string): Transaction[] => {
    return loadDatabase().transactions[userId] || [];
};
export const addTransactionToFile = (transaction: Transaction): void => {
    const database = loadDatabase();
    const userTransactions = database.transactions[transaction.userId] || [];
    database.transactions[transaction.userId] = [transaction, ...userTransactions];
    saveDatabase(database);
};
export const deleteAllTransactionsForUserFromFile = (userId: string): void => {
    const database = loadDatabase();
    delete database.transactions[userId];
    saveDatabase(database);
};

// --- Community Goal "File" ---
export const getCommunityGoalFromFile = (): CommunityGoal | null => {
    const database = loadDatabase();
    if (database.communityGoal && new Date(database.communityGoal.deadline) < new Date()) {
        database.communityGoal = generateNewGoal();
        database.communityRewardClaim = null; // Reset claims too
        saveDatabase(database);
    }
    return database.communityGoal;
};
export const saveCommunityGoalToFile = (goal: CommunityGoal): void => {
    const database = loadDatabase();
    database.communityGoal = goal;
    saveDatabase(database);
};

// --- Community Claim "File" ---
export const getCommunityRewardClaimFromFile = (): CommunityRewardClaim | null => {
    return loadDatabase().communityRewardClaim;
};
export const saveCommunityRewardClaimToFile = (claim: CommunityRewardClaim | null): void => {
    const database = loadDatabase();
    database.communityRewardClaim = claim;
    saveDatabase(database);
};

// --- System Config "File" ---
export const getSystemConfigFromFile = (): SystemConfig => {
    return loadDatabase().systemConfig;
};
export const saveSystemConfigToFile = (config: SystemConfig): void => {
    const database = loadDatabase();
    database.systemConfig = config;
    saveDatabase(database);
};

// --- Admin/Reset Functions ---
export const resetCommunityGoalDataInFile = (): CommunityGoal => {
    const database = loadDatabase();
    const newGoal = generateNewGoal();
    database.communityGoal = newGoal;
    database.communityRewardClaim = null;
    saveDatabase(database);
    return newGoal;
};
