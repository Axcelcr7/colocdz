import type {
  ExpenseCategory,
  ExpenseItem,
  GroupCategory,
  GroupDetailResponse,
  GroupMember,
  GroupSummary,
  PaymentMethod,
  PublicUser,
  RateConvertResponse,
  SettlementItem,
  SettlementStatus,
  SplitMode,
  SupportedCurrency,
} from '../types/coloc.ts';

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export class ApiClient {
  private token: string | null = null;

  setToken(token: string | null): void {
    this.token = token;
  }

  getToken(): string | null {
    return this.token;
  }

  private async request<T>(
    path: string,
    options: RequestInit = {}
  ): Promise<T> {
    const headers = new Headers(options.headers);
    if (!headers.has('Content-Type') && options.body) {
      headers.set('Content-Type', 'application/json');
    }
    if (this.token) {
      headers.set('Authorization', `Bearer ${this.token}`);
    }

    const res = await fetch(path, {
      ...options,
      headers,
    });

    const contentType = res.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');
    const payload = isJson ? await res.json() : null;

    if (!res.ok) {
      const message =
        payload && typeof payload.error === 'string'
          ? payload.error
          : `Erreur HTTP ${res.status}`;
      throw new ApiError(message, res.status);
    }

    return payload as T;
  }

  async checkHealth(): Promise<{ status: string }> {
    return this.request('/health');
  }

  async login(
    email: string,
    password: string
  ): Promise<{ user: PublicUser; token: string }> {
    return this.request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
  }

  async register(
    fullName: string,
    email: string,
    password: string
  ): Promise<{ user: PublicUser; token: string }> {
    return this.request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ fullName, email, password }),
    });
  }

  async listGroups(): Promise<{ groups: GroupSummary[] }> {
    return this.request('/api/groups');
  }

  async createGroup(params: {
    name: string;
    description: string;
    category: GroupCategory;
    memberEmails: string[];
  }): Promise<{ group: GroupSummary }> {
    return this.request('/api/groups', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  }

  async getGroupDetail(groupId: number): Promise<GroupDetailResponse> {
    return this.request(`/api/groups/${groupId}`);
  }

  async deleteGroup(groupId: number): Promise<{ deleted: boolean }> {
    return this.request(`/api/groups/${groupId}`, { method: 'DELETE' });
  }

  async addMember(
    groupId: number,
    email: string
  ): Promise<{ members: GroupMember[] }> {
    return this.request(`/api/groups/${groupId}/members`, {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  }

  async removeMember(
    groupId: number,
    userId: number
  ): Promise<{ members: GroupMember[] }> {
    return this.request(`/api/groups/${groupId}/members/${userId}`, {
      method: 'DELETE',
    });
  }

  async searchUsers(query: string): Promise<{ users: PublicUser[] }> {
    return this.request(`/api/users/search?q=${encodeURIComponent(query)}`);
  }

  async convertRate(
    from: SupportedCurrency,
    amount?: string
  ): Promise<RateConvertResponse> {
    const qs = new URLSearchParams({ from });
    if (amount && amount.trim() !== '') qs.set('amount', amount.trim());
    return this.request(`/api/rates/convert?${qs.toString()}`);
  }

  async createExpense(
    groupId: number,
    payload: {
      description: string;
      category: ExpenseCategory;
      paidByUserId: number;
      originalCurrency: SupportedCurrency;
      originalAmount: string;
      expenseDate: string;
      splitMode: SplitMode;
      participantUserIds?: number[];
      exactShares?: Array<{ userId: number; amountDzd: string }>;
      percentageShares?: Array<{ userId: number; percentage: string }>;
    }
  ): Promise<{ expense: ExpenseItem }> {
    return this.request(`/api/groups/${groupId}/expenses`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async deleteExpense(
    groupId: number,
    expenseId: number
  ): Promise<{ deleted: boolean }> {
    return this.request(`/api/groups/${groupId}/expenses/${expenseId}`, {
      method: 'DELETE',
    });
  }

  async createSettlement(
    groupId: number,
    payload: {
      fromUserId: number;
      toUserId: number;
      amountDzd: string;
      method: PaymentMethod;
      note: string;
    }
  ): Promise<{ settlement: SettlementItem }> {
    return this.request(`/api/groups/${groupId}/settlements`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  async transitionSettlement(
    groupId: number,
    settlementId: number,
    status: Extract<SettlementStatus, 'CONFIRME' | 'ANNULE'>
  ): Promise<{ settlement: SettlementItem }> {
    return this.request(
      `/api/groups/${groupId}/settlements/${settlementId}/transition`,
      {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }
    );
  }
}

export const apiClient = new ApiClient();
