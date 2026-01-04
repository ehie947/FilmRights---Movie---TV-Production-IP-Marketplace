import { describe, it, expect, beforeEach } from 'vitest';

// Mock types
interface Account {
  address: string;
  balance: number;
}

interface ContractResponse {
  result: string;
  events: any[];
}

// Mock Chain implementation
class MockChain {
  private state: Map<string, any> = new Map();
  private accounts: Account[];
  
  constructor(accounts: Account[]) {
    this.accounts = accounts;
    this.state.set('ip-nonce', 0);
    this.state.set('production-nonce', 0);
    this.state.set('deal-nonce', 0);
    this.state.set('platform-fee', 3);
    this.state.set('ips', new Map());
    this.state.set('options', new Map());
    this.state.set('ownership', new Map());
    this.state.set('productions', new Map());
    this.state.set('creators', new Map());
    this.state.set('credits', new Map());
    this.state.set('royalty-rules', new Map());
    this.state.set('collaborations', new Map());
  }

  callReadOnly(contract: string, method: string, args: any[], sender: string): ContractResponse {
    const ips = this.state.get('ips');
    const options = this.state.get('options');
    const ownership = this.state.get('ownership');
    const productions = this.state.get('productions');
    const creators = this.state.get('creators');
    const credits = this.state.get('credits');
    const royaltyRules = this.state.get('royalty-rules');
    
    if (method === 'get-ip') {
      const ipId = args[0];
      return { 
        result: ips.has(ipId) ? `(some ${JSON.stringify(ips.get(ipId))})` : 'none',
        events: []
      };
    }
    
    if (method === 'get-option') {
      const optionId = args[0];
      return {
        result: options.has(optionId) ? `(some ${JSON.stringify(options.get(optionId))})` : 'none',
        events: []
      };
    }
    
    if (method === 'get-ownership') {
      const ipId = args[0];
      return {
        result: ownership.has(ipId) ? `(some ${JSON.stringify(ownership.get(ipId))})` : 'none',
        events: []
      };
    }
    
    if (method === 'get-production') {
      const prodId = args[0];
      return {
        result: productions.has(prodId) ? `(some ${JSON.stringify(productions.get(prodId))})` : 'none',
        events: []
      };
    }
    
    if (method === 'get-creator-profile') {
      const creator = args[0];
      return {
        result: creators.has(creator) ? `(some ${JSON.stringify(creators.get(creator))})` : 'none',
        events: []
      };
    }
    
    if (method === 'get-credit') {
      const [prodId, contributor] = args;
      const key = `${prodId}-${contributor}`;
      return {
        result: credits.has(key) ? `(some ${JSON.stringify(credits.get(key))})` : 'none',
        events: []
      };
    }
    
    if (method === 'check-option-active') {
      const [optionId, timestamp] = args;
      const option = options.get(optionId);
      const isActive = option && option.active && timestamp <= option.endTimestamp && !option.exercised;
      return { result: `(ok ${isActive})`, events: [] };
    }
    
    if (method === 'get-royalty-rule') {
      const [prodId, beneficiary] = args;
      const key = `${prodId}-${beneficiary}`;
      return {
        result: royaltyRules.has(key) ? `(some ${JSON.stringify(royaltyRules.get(key))})` : 'none',
        events: []
      };
    }
    
    if (method === 'get-total-ips') {
      return { result: `(ok u${this.state.get('ip-nonce')})`, events: [] };
    }
    
    if (method === 'get-total-productions') {
      return { result: `(ok u${this.state.get('production-nonce')})`, events: [] };
    }
    
    if (method === 'get-platform-fee-rate') {
      return { result: `(ok u${this.state.get('platform-fee')})`, events: [] };
    }
    
    return { result: 'none', events: [] };
  }

  callPublic(contract: string, method: string, args: any[], sender: string): ContractResponse {
    const ips = this.state.get('ips');
    const options = this.state.get('options');
    const ownership = this.state.get('ownership');
    const productions = this.state.get('productions');
    const creators = this.state.get('creators');
    const credits = this.state.get('credits');
    const royaltyRules = this.state.get('royalty-rules');
    const collaborations = this.state.get('collaborations');
    
    if (method === 'register-creator') {
      const [displayName, profileType] = args;
      if (creators.has(sender)) {
        return { result: '(err u102)', events: [] };
      }
      creators.set(sender, {
        displayName,
        profileType,
        verified: false,
        totalIps: 0,
        totalDeals: 0,
        totalEarnings: 0,
        reputationScore: 100
      });
      return { result: '(ok true)', events: [] };
    }
    
    if (method === 'register-ip') {
      const [title, ipType, genre, logline, contentHash, optionPrice, purchasePrice, timestamp] = args;
      if (!creators.has(sender)) {
        return { result: '(err u101)', events: [] };
      }
      if (optionPrice <= 0 || purchasePrice <= optionPrice) {
        if (purchasePrice <= optionPrice) return { result: '(err u105)', events: [] };
      }
      
      const ipId = this.state.get('ip-nonce') + 1;
      ips.set(ipId, {
        creator: sender,
        title,
        ipType,
        genre,
        logline,
        contentHash,
        optionPrice,
        purchasePrice,
        registeredTimestamp: timestamp,
        available: true,
        optionCount: 0,
        saleCount: 0,
        totalRevenue: 0,
        activeOptionId: 0
      });
      
      this.state.set('ip-nonce', ipId);
      const creator = creators.get(sender);
      creator.totalIps += 1;
      
      return { result: `(ok u${ipId})`, events: [] };
    }
    
    if (method === 'purchase-option') {
      const [ipId, periodType, timestamp] = args;
      const ip = ips.get(ipId);
      
      if (!ip || !ip.available) {
        return { result: '(err u107)', events: [] };
      }
      if (ip.activeOptionId !== 0) {
        return { result: '(err u102)', events: [] };
      }
      
      let duration = 0;
      if (periodType === 'short') duration = 7776000;
      else if (periodType === 'standard') duration = 15552000;
      else if (periodType === 'long') duration = 31536000;
      
      const optionId = this.state.get('deal-nonce') + 1;
      options.set(optionId, {
        ipId,
        producer: sender,
        startTimestamp: timestamp,
        endTimestamp: timestamp + duration,
        optionPrice: ip.optionPrice,
        purchasePrice: ip.purchasePrice,
        active: true,
        exercised: false,
        extensionCount: 0
      });
      
      ip.available = false;
      ip.optionCount += 1;
      ip.totalRevenue += ip.optionPrice;
      ip.activeOptionId = optionId;
      
      this.state.set('deal-nonce', optionId);
      
      const creator = creators.get(ip.creator);
      const fee = Math.floor((ip.optionPrice * this.state.get('platform-fee')) / 100);
      creator.totalEarnings += (ip.optionPrice - fee);
      
      return { result: `(ok u${optionId})`, events: [] };
    }
    
    if (method === 'exercise-option') {
      const [optionId, timestamp] = args;
      const option = options.get(optionId);
      
      if (!option) {
        return { result: '(err u101)', events: [] };
      }
      if (option.producer !== sender || !option.active || timestamp > option.endTimestamp) {
        return { result: '(err u106)', events: [] };
      }
      
      const ip = ips.get(option.ipId);
      option.exercised = true;
      option.active = false;
      
      ownership.set(option.ipId, {
        owner: sender,
        purchaseTimestamp: timestamp,
        purchasePrice: option.purchasePrice,
        originalCreator: ip.creator,
        royaltyPercentage: 10,
        sublicenseAllowed: true
      });
      
      ip.saleCount += 1;
      ip.totalRevenue += option.purchasePrice;
      ip.activeOptionId = 0;
      
      return { result: '(ok true)', events: [] };
    }
    
    if (method === 'purchase-rights') {
      const [ipId, royaltyPercentage, timestamp] = args;
      const ip = ips.get(ipId);
      
      if (!ip || !ip.available) {
        return { result: '(err u107)', events: [] };
      }
      if (royaltyPercentage > 50) {
        return { result: '(err u108)', events: [] };
      }
      
      ownership.set(ipId, {
        owner: sender,
        purchaseTimestamp: timestamp,
        purchasePrice: ip.purchasePrice,
        originalCreator: ip.creator,
        royaltyPercentage,
        sublicenseAllowed: true
      });
      
      ip.available = false;
      ip.saleCount += 1;
      ip.totalRevenue += ip.purchasePrice;
      ip.activeOptionId = 0;
      
      return { result: '(ok true)', events: [] };
    }
    
    if (method === 'create-production') {
      const [ipId, title, prodType, budget, timestamp] = args;
      const own = ownership.get(ipId);
      
      if (!own || own.owner !== sender) {
        return { result: '(err u104)', events: [] };
      }
      
      const prodId = this.state.get('production-nonce') + 1;
      productions.set(prodId, {
        producer: sender,
        ipId,
        title,
        productionType: prodType,
        budget,
        startTimestamp: timestamp,
        status: 'development',
        revenue: 0,
        active: true
      });
      
      this.state.set('production-nonce', prodId);
      return { result: `(ok u${prodId})`, events: [] };
    }
    
    if (method === 'add-production-credit') {
      const [prodId, contributor, role, contributionType, timestamp] = args;
      const production = productions.get(prodId);
      
      if (!production || production.producer !== sender) {
        return { result: '(err u104)', events: [] };
      }
      if (!production.active) {
        return { result: '(err u109)', events: [] };
      }
      
      const key = `${prodId}-${contributor}`;
      credits.set(key, {
        role,
        creditTimestamp: timestamp,
        contributionType,
        verified: true
      });
      
      return { result: '(ok true)', events: [] };
    }
    
    if (method === 'set-royalty-rule') {
      const [prodId, beneficiary, percentage, ruleType] = args;
      const production = productions.get(prodId);
      
      if (!production || production.producer !== sender) {
        return { result: '(err u104)', events: [] };
      }
      if (percentage > 100) {
        return { result: '(err u108)', events: [] };
      }
      
      const key = `${prodId}-${beneficiary}`;
      royaltyRules.set(key, {
        percentage,
        ruleType,
        totalClaimed: 0,
        active: true
      });
      
      return { result: '(ok true)', events: [] };
    }
    
    if (method === 'update-production-status') {
      const [prodId, newStatus] = args;
      const production = productions.get(prodId);
      
      if (!production || production.producer !== sender) {
        return { result: '(err u104)', events: [] };
      }
      
      production.status = newStatus;
      return { result: '(ok true)', events: [] };
    }
    
    if (method === 'extend-option') {
      const [optionId, extensionDays, extensionFee, timestamp] = args;
      const option = options.get(optionId);
      
      if (!option || option.producer !== sender || !option.active) {
        return { result: '(err u104)', events: [] };
      }
      if (option.extensionCount >= 3) {
        return { result: '(err u105)', events: [] };
      }
      
      const extensionSeconds = extensionDays * 86400;
      option.endTimestamp += extensionSeconds;
      option.extensionCount += 1;
      
      return { result: '(ok true)', events: [] };
    }
    
    if (method === 'add-collaborator') {
      const [ipId, collaborator, contributionPct, role, timestamp] = args;
      const ip = ips.get(ipId);
      
      if (!ip || ip.creator !== sender) {
        return { result: '(err u104)', events: [] };
      }
      if (contributionPct > 100) {
        return { result: '(err u108)', events: [] };
      }
      
      const key = `${ipId}-${collaborator}`;
      collaborations.set(key, {
        contributionPercentage: contributionPct,
        role,
        agreementTimestamp: timestamp,
        active: true
      });
      
      return { result: '(ok true)', events: [] };
    }
    
    if (method === 'release-expired-option') {
      const [ipId, timestamp] = args;
      const ip = ips.get(ipId);
      
      if (!ip || ip.activeOptionId === 0) {
        return { result: '(err u101)', events: [] };
      }
      
      const option = options.get(ip.activeOptionId);
      if (!option || timestamp <= option.endTimestamp || option.exercised) {
        return { result: '(err u106)', events: [] };
      }
      
      option.active = false;
      ip.available = true;
      ip.activeOptionId = 0;
      
      return { result: '(ok true)', events: [] };
    }
    
    return { result: '(err u100)', events: [] };
  }
}

describe('FilmRights - Movie & TV Production IP Marketplace', () => {
  let chain: MockChain;
  let deployer: Account;
  let writer: Account;
  let producer: Account;
  let studio: Account;
  const currentTime = 1704398400; // Jan 4, 2026

  beforeEach(() => {
    deployer = { address: 'ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM', balance: 1000000 };
    writer = { address: 'ST1SJ3DTE5DN7X54YDH5D64R3BCB6A2AG2ZQ8YPD5', balance: 1000000 };
    producer = { address: 'ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG', balance: 1000000 };
    studio = { address: 'ST2JHG361ZXG51QTKY2NQCVBPPRRE2KZB1HR05NNC', balance: 1000000 };
    
    chain = new MockChain([deployer, writer, producer, studio]);
  });

  describe('Creator Registration & IP Registration', () => {
    it('should register a creator successfully', () => {
      const response = chain.callPublic(
        'filmrights',
        'register-creator',
        ['John Doe', 'writer'],
        writer.address
      );
      
      expect(response.result).toBe('(ok true)');
      
      const profile = chain.callReadOnly('filmrights', 'get-creator-profile', [writer.address], writer.address);
      expect(profile.result).toContain('John Doe');
      expect(profile.result).toContain('writer');
    });

    it('should prevent duplicate creator registration', () => {
      chain.callPublic('filmrights', 'create-production',
        [1, 'Revenue Film', 'feature', 10000000, currentTime], producer.address);
    });

    it('should set royalty distribution rules', () => {
      chain.callPublic('filmrights', 'create-production',
        [1, 'Film', 'feature', 5000000, currentTime], producer.address);
      
      const response = chain.callPublic(
        'filmrights',
        'set-royalty-rule',
        [1, writer.address, 20, 'writer'],
        producer.address
      );
      
      expect(response.result).toBe('(ok true)');
      
      const rule = chain.callReadOnly('filmrights', 'get-royalty-rule', [1, writer.address], producer.address);
      expect(rule.result).toContain('"percentage":20');
      expect(rule.result).toContain('"ruleType":"writer"');
    });

    it('should enforce percentage limits on royalty rules', () => {
      chain.callPublic('filmrights', 'create-production',
        [1, 'Film', 'feature', 5000000, currentTime], producer.address);
      
      const response = chain.callPublic(
        'filmrights',
        'set-royalty-rule',
        [1, writer.address, 150, 'writer'],
        producer.address
      );
      
      expect(response.result).toBe('(err u108)');
    });
  });

  describe('Collaboration Management', () => {
    beforeEach(() => {
      chain.callPublic('filmrights', 'register-creator', ['Lead Writer', 'writer'], writer.address);
      chain.callPublic('filmrights', 'register-ip',
        ['Collab Script', 'screenplay', 'Drama', 'Collaborative work', 'hash', 60000, 600000, currentTime],
        writer.address);
    });

    it('should add collaborator to IP', () => {
      const response = chain.callPublic(
        'filmrights',
        'add-collaborator',
        [1, producer.address, 30, 'Co-Writer', currentTime],
        writer.address
      );
      
      expect(response.result).toBe('(ok true)');
    });

    it('should enforce contribution percentage limits', () => {
      const response = chain.callPublic(
        'filmrights',
        'add-collaborator',
        [1, producer.address, 150, 'Co-Writer', currentTime],
        writer.address
      );
      
      expect(response.result).toBe('(err u108)');
    });

    it('should prevent unauthorized collaboration additions', () => {
      const response = chain.callPublic(
        'filmrights',
        'add-collaborator',
        [1, studio.address, 25, 'Co-Writer', currentTime],
        producer.address
      );
      
      expect(response.result).toBe('(err u104)');
    });
  });

  describe('Platform Economics', () => {
    it('should track platform fee rate', () => {
      const fee = chain.callReadOnly('filmrights', 'get-platform-fee-rate', [], deployer.address);
      expect(fee.result).toBe('(ok u3)');
    });

    it('should calculate revenue splits correctly', () => {
      chain.callPublic('filmrights', 'register-creator', ['Writer', 'writer'], writer.address);
      chain.callPublic('filmrights', 'register-ip',
        ['Fee Test', 'screenplay', 'Drama', 'Story', 'hash', 100000, 1000000, currentTime],
        writer.address);
      
      chain.callPublic('filmrights', 'purchase-option', [1, 'standard', currentTime], producer.address);
      
      const creator = chain.callReadOnly('filmrights', 'get-creator-profile', [writer.address], writer.address);
      // Creator should receive 97% (100000 - 3% fee = 97000)
      expect(creator.result).toContain('"totalEarnings":97000');
    });
  });

  describe('Integration Workflows', () => {
    it('should complete full option-to-production lifecycle', () => {
      // Register creator and IP
      chain.callPublic('filmrights', 'register-creator', ['Screenwriter', 'writer'], writer.address);
      chain.callPublic('filmrights', 'register-ip',
        ['Epic Story', 'screenplay', 'Sci-Fi', 'Space adventure', 'hash', 75000, 750000, currentTime],
        writer.address);
      
      // Purchase option
      chain.callPublic('filmrights', 'purchase-option', [1, 'long', currentTime], producer.address);
      
      // Exercise option
      chain.callPublic('filmrights', 'exercise-option', [1, currentTime + 1000], producer.address);
      
      // Create production
      chain.callPublic('filmrights', 'create-production',
        [1, 'Epic: The Movie', 'feature', 50000000, currentTime + 2000], producer.address);
      
      // Add credits
      chain.callPublic('filmrights', 'add-production-credit',
        [1, writer.address, 'Writer', 'Screenplay', currentTime + 3000], producer.address);
      
      // Set royalty rules
      const royaltyResponse = chain.callPublic('filmrights', 'set-royalty-rule',
        [1, writer.address, 5, 'writer'], producer.address);
      
      expect(royaltyResponse.result).toBe('(ok true)');
      
      // Verify full chain
      const ip = chain.callReadOnly('filmrights', 'get-ip', [1], writer.address);
      const ownership = chain.callReadOnly('filmrights', 'get-ownership', [1], producer.address);
      const production = chain.callReadOnly('filmrights', 'get-production', [1], producer.address);
      const credit = chain.callReadOnly('filmrights', 'get-credit', [1, writer.address], producer.address);
      
      expect(ip.result).toContain('"saleCount":1');
      expect(ownership.result).toContain(producer.address);
      expect(production.result).toContain('Epic: The Movie');
      expect(credit.result).toContain('Writer');
    });
  });
});filmrights', 'register-creator', ['John Doe', 'writer'], writer.address);
      const duplicate = chain.callPublic('filmrights', 'register-creator', ['John Doe', 'writer'], writer.address);
      
      expect(duplicate.result).toBe('(err u102)');
    });

    it('should register intellectual property', () => {
      chain.callPublic('filmrights', 'register-creator', ['Jane Writer', 'writer'], writer.address);
      
      const response = chain.callPublic(
        'filmrights',
        'register-ip',
        [
          'The Last Mission',
          'screenplay',
          'Action/Thriller',
          'A retired spy must complete one final mission',
          'QmX...hash',
          50000, // option price
          500000, // purchase price
          currentTime
        ],
        writer.address
      );
      
      expect(response.result).toBe('(ok u1)');
      
      const ip = chain.callReadOnly('filmrights', 'get-ip', [1], writer.address);
      expect(ip.result).toContain('The Last Mission');
      expect(ip.result).toContain('screenplay');
    });

    it('should enforce purchase price greater than option price', () => {
      chain.callPublic('filmrights', 'register-creator', ['Writer', 'writer'], writer.address);
      
      const response = chain.callPublic(
        'filmrights',
        'register-ip',
        ['Bad Pricing', 'screenplay', 'Drama', 'Logline', 'hash', 100000, 90000, currentTime],
        writer.address
      );
      
      expect(response.result).toBe('(err u105)');
    });

    it('should track total IPs registered', () => {
      chain.callPublic('filmrights', 'register-creator', ['Writer', 'writer'], writer.address);
      chain.callPublic('filmrights', 'register-ip',
        ['Script 1', 'screenplay', 'Drama', 'Story 1', 'hash1', 50000, 500000, currentTime],
        writer.address);
      chain.callPublic('filmrights', 'register-ip',
        ['Script 2', 'screenplay', 'Comedy', 'Story 2', 'hash2', 60000, 600000, currentTime],
        writer.address);
      
      const total = chain.callReadOnly('filmrights', 'get-total-ips', [], deployer.address);
      expect(total.result).toBe('(ok u2)');
    });
  });

  describe('Option Agreements', () => {
    beforeEach(() => {
      chain.callPublic('filmrights', 'register-creator', ['Writer', 'writer'], writer.address);
      chain.callPublic('filmrights', 'register-ip',
        ['Hot Script', 'screenplay', 'Thriller', 'Exciting story', 'hash', 80000, 800000, currentTime],
        writer.address);
    });

    it('should purchase a standard option', () => {
      const response = chain.callPublic(
        'filmrights',
        'purchase-option',
        [1, 'standard', currentTime],
        producer.address
      );
      
      expect(response.result).toBe('(ok u1)');
      
      const option = chain.callReadOnly('filmrights', 'get-option', [1], producer.address);
      expect(option.result).toContain('"active":true');
      expect(option.result).toContain('"exercised":false');
    });

    it('should calculate correct expiry for different periods', () => {
      chain.callPublic('filmrights', 'purchase-option', [1, 'short', currentTime], producer.address);
      
      const option = chain.callReadOnly('filmrights', 'get-option', [1], producer.address);
      const futureTime = currentTime + 7776000 - 1000; // Just before 90 days
      
      const isActive = chain.callReadOnly('filmrights', 'check-option-active', [1, futureTime], producer.address);
      expect(isActive.result).toBe('(ok true)');
    });

    it('should prevent multiple active options on same IP', () => {
      chain.callPublic('filmrights', 'purchase-option', [1, 'standard', currentTime], producer.address);
      
      const duplicate = chain.callPublic('filmrights', 'purchase-option', [1, 'standard', currentTime], studio.address);
      expect(duplicate.result).toBe('(err u102)');
    });

    it('should mark IP as unavailable when option is active', () => {
      chain.callPublic('filmrights', 'purchase-option', [1, 'long', currentTime], producer.address);
      
      const ip = chain.callReadOnly('filmrights', 'get-ip', [1], writer.address);
      expect(ip.result).toContain('"available":false');
      expect(ip.result).toContain('"activeOptionId":1');
    });

    it('should extend option period', () => {
      chain.callPublic('filmrights', 'purchase-option', [1, 'standard', currentTime], producer.address);
      
      const response = chain.callPublic(
        'filmrights',
        'extend-option',
        [1, 30, 20000, currentTime + 1000],
        producer.address
      );
      
      expect(response.result).toBe('(ok true)');
      
      const option = chain.callReadOnly('filmrights', 'get-option', [1], producer.address);
      expect(option.result).toContain('"extensionCount":1');
    });

    it('should limit extensions to 3', () => {
      chain.callPublic('filmrights', 'purchase-option', [1, 'standard', currentTime], producer.address);
      chain.callPublic('filmrights', 'extend-option', [1, 30, 20000, currentTime], producer.address);
      chain.callPublic('filmrights', 'extend-option', [1, 30, 20000, currentTime], producer.address);
      chain.callPublic('filmrights', 'extend-option', [1, 30, 20000, currentTime], producer.address);
      
      const fourthExtension = chain.callPublic('filmrights', 'extend-option', [1, 30, 20000, currentTime], producer.address);
      expect(fourthExtension.result).toBe('(err u105)');
    });
  });

  describe('Exercising Options & Rights Purchase', () => {
    beforeEach(() => {
      chain.callPublic('filmrights', 'register-creator', ['Writer', 'writer'], writer.address);
      chain.callPublic('filmrights', 'register-ip',
        ['Blockbuster Script', 'screenplay', 'Action', 'Big action film', 'hash', 100000, 1000000, currentTime],
        writer.address);
    });

    it('should exercise option to purchase rights', () => {
      chain.callPublic('filmrights', 'purchase-option', [1, 'standard', currentTime], producer.address);
      
      const response = chain.callPublic(
        'filmrights',
        'exercise-option',
        [1, currentTime + 1000],
        producer.address
      );
      
      expect(response.result).toBe('(ok true)');
      
      const ownership = chain.callReadOnly('filmrights', 'get-ownership', [1], producer.address);
      expect(ownership.result).toContain(producer.address);
      expect(ownership.result).toContain('"royaltyPercentage":10');
    });

    it('should mark option as exercised', () => {
      chain.callPublic('filmrights', 'purchase-option', [1, 'standard', currentTime], producer.address);
      chain.callPublic('filmrights', 'exercise-option', [1, currentTime + 1000], producer.address);
      
      const option = chain.callReadOnly('filmrights', 'get-option', [1], producer.address);
      expect(option.result).toContain('"exercised":true');
      expect(option.result).toContain('"active":false');
    });

    it('should allow direct purchase without option', () => {
      const response = chain.callPublic(
        'filmrights',
        'purchase-rights',
        [1, 15, currentTime],
        studio.address
      );
      
      expect(response.result).toBe('(ok true)');
      
      const ownership = chain.callReadOnly('filmrights', 'get-ownership', [1], studio.address);
      expect(ownership.result).toContain(studio.address);
      expect(ownership.result).toContain('"royaltyPercentage":15');
    });

    it('should enforce royalty percentage limit', () => {
      const response = chain.callPublic(
        'filmrights',
        'purchase-rights',
        [1, 60, currentTime],
        studio.address
      );
      
      expect(response.result).toBe('(err u108)');
    });

    it('should release expired option', () => {
      chain.callPublic('filmrights', 'purchase-option', [1, 'short', currentTime], producer.address);
      
      const expiredTime = currentTime + 7776001; // Just past 90 days
      const response = chain.callPublic(
        'filmrights',
        'release-expired-option',
        [1, expiredTime],
        writer.address
      );
      
      expect(response.result).toBe('(ok true)');
      
      const ip = chain.callReadOnly('filmrights', 'get-ip', [1], writer.address);
      expect(ip.result).toContain('"available":true');
      expect(ip.result).toContain('"activeOptionId":0');
    });
  });

  describe('Production Management', () => {
    beforeEach(() => {
      chain.callPublic('filmrights', 'register-creator', ['Writer', 'writer'], writer.address);
      chain.callPublic('filmrights', 'register-ip',
        ['Production Ready', 'screenplay', 'Drama', 'Story', 'hash', 50000, 500000, currentTime],
        writer.address);
      chain.callPublic('filmrights', 'purchase-rights', [1, 10, currentTime], producer.address);
    });

    it('should create production from owned IP', () => {
      const response = chain.callPublic(
        'filmrights',
        'create-production',
        [1, 'The Final Cut', 'feature', 5000000, currentTime],
        producer.address
      );
      
      expect(response.result).toBe('(ok u1)');
      
      const production = chain.callReadOnly('filmrights', 'get-production', [1], producer.address);
      expect(production.result).toContain('The Final Cut');
      expect(production.result).toContain('"status":"development"');
    });

    it('should prevent unauthorized production creation', () => {
      const response = chain.callPublic(
        'filmrights',
        'create-production',
        [1, 'Unauthorized Film', 'feature', 1000000, currentTime],
        studio.address
      );
      
      expect(response.result).toBe('(err u104)');
    });

    it('should add production credits', () => {
      chain.callPublic('filmrights', 'create-production',
        [1, 'My Film', 'feature', 2000000, currentTime], producer.address);
      
      const response = chain.callPublic(
        'filmrights',
        'add-production-credit',
        [1, writer.address, 'Screenwriter', 'Original Screenplay', currentTime + 100],
        producer.address
      );
      
      expect(response.result).toBe('(ok true)');
      
      const credit = chain.callReadOnly('filmrights', 'get-credit', [1, writer.address], producer.address);
      expect(credit.result).toContain('Screenwriter');
      expect(credit.result).toContain('"verified":true');
    });

    it('should update production status', () => {
      chain.callPublic('filmrights', 'create-production',
        [1, 'Film Project', 'feature', 3000000, currentTime], producer.address);
      
      const response = chain.callPublic(
        'filmrights',
        'update-production-status',
        [1, 'production'],
        producer.address
      );
      
      expect(response.result).toBe('(ok true)');
      
      const production = chain.callReadOnly('filmrights', 'get-production', [1], producer.address);
      expect(production.result).toContain('"status":"production"');
    });
  });

  describe('Royalty Management', () => {
    beforeEach(() => {
      chain.callPublic('filmrights', 'register-creator', ['Writer', 'writer'], writer.address);
      chain.callPublic('filmrights', 'register-ip',
        ['Royalty Test', 'screenplay', 'Drama', 'Story', 'hash', 50000, 500000, currentTime],
        writer.address);
      chain.callPublic('filmrights', 'purchase-rights', [1, 10, currentTime], producer.address);
      chain.callPublic('