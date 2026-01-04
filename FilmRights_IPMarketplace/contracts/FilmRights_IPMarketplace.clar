;; FilmRights - Movie & TV Production IP Marketplace
;; Manages intellectual property rights for film & TV productions
;; Handles script licensing, option agreements, royalty distributions, and production credits

;; Constants
(define-constant contract-owner tx-sender)
(define-constant err-owner-only (err u100))
(define-constant err-not-found (err u101))
(define-constant err-already-exists (err u102))
(define-constant err-insufficient-funds (err u103))
(define-constant err-unauthorized (err u104))
(define-constant err-invalid-amount (err u105))
(define-constant err-option-expired (err u106))
(define-constant err-rights-unavailable (err u107))
(define-constant err-invalid-percentage (err u108))
(define-constant err-production-inactive (err u109))
(define-constant err-already-claimed (err u110))

;; Option periods (in seconds)
(define-constant option-period-short u7776000) ;; 90 days
(define-constant option-period-standard u15552000) ;; 180 days
(define-constant option-period-long u31536000) ;; 365 days

;; Data Variables
(define-data-var ip-nonce uint u0)
(define-data-var production-nonce uint u0)
(define-data-var deal-nonce uint u0)
(define-data-var platform-fee uint u3) ;; 3% platform fee

;; Data Maps

;; Intellectual Property (scripts, books, concepts)
(define-map intellectual-property
  { ip-id: uint }
  {
    creator: principal,
    title: (string-ascii 100),
    ip-type: (string-ascii 30), ;; "screenplay", "book", "concept", "treatment", "pitch"
    genre: (string-ascii 50),
    logline: (string-ascii 500),
    content-hash: (string-ascii 64), ;; IPFS/encrypted storage hash
    option-price: uint,
    purchase-price: uint,
    registered-timestamp: uint,
    available: bool,
    option-count: uint,
    sale-count: uint,
    total-revenue: uint,
    active-option-id: uint ;; Track active option to avoid recursion
  }
)

;; Option Agreements (temporary exclusive rights)
(define-map option-agreements
  { option-id: uint }
  {
    ip-id: uint,
    producer: principal,
    start-timestamp: uint,
    end-timestamp: uint,
    option-price: uint,
    purchase-price: uint, ;; agreed price if exercised
    active: bool,
    exercised: bool,
    extension-count: uint
  }
)

;; Rights Ownership (full ownership transfers)
(define-map rights-ownership
  { ip-id: uint }
  {
    owner: principal,
    purchase-timestamp: uint,
    purchase-price: uint,
    original-creator: principal,
    royalty-percentage: uint, ;; percentage for original creator
    sublicense-allowed: bool
  }
)

;; Production Projects
(define-map productions
  { production-id: uint }
  {
    producer: principal,
    ip-id: uint,
    title: (string-ascii 100),
    production-type: (string-ascii 30), ;; "feature", "tv-series", "short", "documentary"
    budget: uint,
    start-timestamp: uint,
    status: (string-ascii 20), ;; "development", "pre-production", "production", "post", "released"
    revenue: uint,
    active: bool
  }
)

;; Production Credits (immutable record)
(define-map production-credits
  { production-id: uint, contributor: principal }
  {
    role: (string-ascii 50),
    credit-timestamp: uint,
    contribution-type: (string-ascii 50),
    verified: bool
  }
)

;; Royalty Distribution Rules
(define-map royalty-rules
  { production-id: uint, beneficiary: principal }
  {
    percentage: uint,
    rule-type: (string-ascii 30), ;; "writer", "producer", "investor", "creator"
    total-claimed: uint,
    active: bool
  }
)

;; Deal Memorandums
(define-map deal-memos
  { deal-id: uint }
  {
    ip-id: uint,
    buyer: principal,
    seller: principal,
    deal-type: (string-ascii 30), ;; "option", "purchase", "license"
    amount: uint,
    timestamp: uint,
    terms-hash: (string-ascii 64),
    executed: bool
  }
)

;; Creator Profiles
(define-map creators
  { creator: principal }
  {
    display-name: (string-ascii 50),
    profile-type: (string-ascii 30), ;; "writer", "producer", "studio", "agent"
    verified: bool,
    total-ips: uint,
    total-deals: uint,
    total-earnings: uint,
    reputation-score: uint
  }
)

;; Collaboration Agreements
(define-map collaborations
  { ip-id: uint, collaborator: principal }
  {
    contribution-percentage: uint,
    role: (string-ascii 50),
    agreement-timestamp: uint,
    active: bool
  }
)

;; Revenue Tracking per Production
(define-map revenue-distributions
  { production-id: uint, distribution-id: uint }
  {
    total-amount: uint,
    distribution-timestamp: uint,
    source: (string-ascii 50), ;; "box-office", "streaming", "syndication", "merchandise"
    distributed: bool
  }
)

;; Dispute Records
(define-map disputes
  { dispute-id: uint }
  {
    ip-id: uint,
    claimant: principal,
    respondent: principal,
    dispute-type: (string-ascii 50),
    filed-timestamp: uint,
    resolved: bool,
    resolution: (string-ascii 500)
  }
)

;; Private Functions

;; Calculate option expiry
(define-private (calculate-option-expiry (start-time uint) (period-type (string-ascii 20)))
  (if (is-eq period-type "short")
    (+ start-time option-period-short)
    (if (is-eq period-type "standard")
      (+ start-time option-period-standard)
      (if (is-eq period-type "long")
        (+ start-time option-period-long)
        u0
      )
    )
  )
)

;; Calculate platform fee
(define-private (calculate-fee (amount uint))
  (/ (* amount (var-get platform-fee)) u100)
)

;; Distribute royalty payment
(define-private (distribute-royalty 
    (production-id uint) 
    (beneficiary principal) 
    (total-amount uint))
  (match (map-get? royalty-rules { production-id: production-id, beneficiary: beneficiary })
    rule
      (let
        (
          (share (/ (* total-amount (get percentage rule)) u100))
        )
        (if (> share u0)
          (begin
            (try! (as-contract (stx-transfer? share tx-sender beneficiary)))
            (map-set royalty-rules
              { production-id: production-id, beneficiary: beneficiary }
              (merge rule { total-claimed: (+ (get total-claimed rule) share) })
            )
            (ok share)
          )
          (ok u0)
        )
      )
    (ok u0)
  )
)

;; Public Functions

;; Register as creator/producer
(define-public (register-creator 
    (display-name (string-ascii 50))
    (profile-type (string-ascii 30)))
  (begin
    (asserts! (is-none (map-get? creators { creator: tx-sender })) err-already-exists)
    (map-set creators
      { creator: tx-sender }
      {
        display-name: display-name,
        profile-type: profile-type,
        verified: false,
        total-ips: u0,
        total-deals: u0,
        total-earnings: u0,
        reputation-score: u100
      }
    )
    (ok true)
  )
)

;; Register intellectual property
(define-public (register-ip
    (title (string-ascii 100))
    (ip-type (string-ascii 30))
    (genre (string-ascii 50))
    (logline (string-ascii 500))
    (content-hash (string-ascii 64))
    (option-price uint)
    (purchase-price uint)
    (current-timestamp uint))
  (let
    (
      (ip-id (+ (var-get ip-nonce) u1))
      (creator-data (unwrap! (map-get? creators { creator: tx-sender }) err-not-found))
    )
    (asserts! (> option-price u0) err-invalid-amount)
    (asserts! (> purchase-price option-price) err-invalid-amount)
    
    (map-set intellectual-property
      { ip-id: ip-id }
      {
        creator: tx-sender,
        title: title,
        ip-type: ip-type,
        genre: genre,
        logline: logline,
        content-hash: content-hash,
        option-price: option-price,
        purchase-price: purchase-price,
        registered-timestamp: current-timestamp,
        available: true,
        option-count: u0,
        sale-count: u0,
        total-revenue: u0,
        active-option-id: u0
      }
    )
    
    (map-set creators
      { creator: tx-sender }
      (merge creator-data { total-ips: (+ (get total-ips creator-data) u1) })
    )
    
    (var-set ip-nonce ip-id)
    (ok ip-id)
  )
)

;; Purchase option agreement (FIXED - no recursion)
(define-public (purchase-option
    (ip-id uint)
    (period-type (string-ascii 20))
    (current-timestamp uint))
  (let
    (
      (ip (unwrap! (map-get? intellectual-property { ip-id: ip-id }) err-not-found))
      (option-id (+ (var-get deal-nonce) u1))
      (expiry (calculate-option-expiry current-timestamp period-type))
      (option-price (get option-price ip))
      (fee-amount (calculate-fee option-price))
      (creator-payment (- option-price fee-amount))
      (active-option (get active-option-id ip))
    )
    (asserts! (get available ip) err-rights-unavailable)
    (asserts! (> expiry current-timestamp) err-invalid-amount)
    
    ;; Check no active option exists using stored ID
    (asserts! (is-eq active-option u0) err-already-exists)
    
    ;; If there's a stored option ID, verify it's actually expired
    (if (> active-option u0)
      (match (map-get? option-agreements { option-id: active-option })
        existing-option
          (asserts! (or 
            (not (get active existing-option))
            (> current-timestamp (get end-timestamp existing-option))) 
            err-already-exists)
        true
      )
      true
    )
    
    ;; Transfer payments
    (try! (stx-transfer? creator-payment tx-sender (get creator ip)))
    (try! (stx-transfer? fee-amount tx-sender (as-contract tx-sender)))
    
    ;; Create option agreement
    (map-set option-agreements
      { option-id: option-id }
      {
        ip-id: ip-id,
        producer: tx-sender,
        start-timestamp: current-timestamp,
        end-timestamp: expiry,
        option-price: option-price,
        purchase-price: (get purchase-price ip),
        active: true,
        exercised: false,
        extension-count: u0
      }
    )
    
    ;; Update IP statistics and store active option ID
    (map-set intellectual-property
      { ip-id: ip-id }
      (merge ip {
        available: false,
        option-count: (+ (get option-count ip) u1),
        total-revenue: (+ (get total-revenue ip) option-price),
        active-option-id: option-id
      })
    )
    
    (var-set deal-nonce option-id)
    (ok option-id)
  )
)

;; Exercise option (convert to full purchase)
(define-public (exercise-option (option-id uint) (current-timestamp uint))
  (let
    (
      (option (unwrap! (map-get? option-agreements { option-id: option-id }) err-not-found))
      (ip (unwrap! (map-get? intellectual-property { ip-id: (get ip-id option) }) err-not-found))
      (purchase-price (get purchase-price option))
      (fee-amount (calculate-fee purchase-price))
      (creator-payment (- purchase-price fee-amount))
    )
    (asserts! (is-eq tx-sender (get producer option)) err-unauthorized)
    (asserts! (get active option) err-option-expired)
    (asserts! (<= current-timestamp (get end-timestamp option)) err-option-expired)
    
    ;; Transfer purchase payment
    (try! (stx-transfer? creator-payment tx-sender (get creator ip)))
    (try! (stx-transfer? fee-amount tx-sender (as-contract tx-sender)))
    
    ;; Mark option as exercised
    (map-set option-agreements
      { option-id: option-id }
      (merge option { exercised: true, active: false })
    )
    
    ;; Transfer ownership
    (map-set rights-ownership
      { ip-id: (get ip-id option) }
      {
        owner: tx-sender,
        purchase-timestamp: current-timestamp,
        purchase-price: purchase-price,
        original-creator: (get creator ip),
        royalty-percentage: u10, ;; 10% royalty to original creator
        sublicense-allowed: true
      }
    )
    
    ;; Update IP statistics and clear active option
    (map-set intellectual-property
      { ip-id: (get ip-id option) }
      (merge ip {
        sale-count: (+ (get sale-count ip) u1),
        total-revenue: (+ (get total-revenue ip) purchase-price),
        active-option-id: u0
      })
    )
    
    (ok true)
  )
)

;; Direct purchase (no option)
(define-public (purchase-rights
    (ip-id uint)
    (royalty-percentage uint)
    (current-timestamp uint))
  (let
    (
      (ip (unwrap! (map-get? intellectual-property { ip-id: ip-id }) err-not-found))
      (purchase-price (get purchase-price ip))
      (fee-amount (calculate-fee purchase-price))
      (creator-payment (- purchase-price fee-amount))
    )
    (asserts! (get available ip) err-rights-unavailable)
    (asserts! (<= royalty-percentage u50) err-invalid-percentage)
    
    ;; Transfer payment
    (try! (stx-transfer? creator-payment tx-sender (get creator ip)))
    (try! (stx-transfer? fee-amount tx-sender (as-contract tx-sender)))
    
    ;; Transfer ownership
    (map-set rights-ownership
      { ip-id: ip-id }
      {
        owner: tx-sender,
        purchase-timestamp: current-timestamp,
        purchase-price: purchase-price,
        original-creator: (get creator ip),
        royalty-percentage: royalty-percentage,
        sublicense-allowed: true
      }
    )
    
    ;; Update IP
    (map-set intellectual-property
      { ip-id: ip-id }
      (merge ip {
        available: false,
        sale-count: (+ (get sale-count ip) u1),
        total-revenue: (+ (get total-revenue ip) purchase-price),
        active-option-id: u0
      })
    )
    
    (ok true)
  )
)

;; Create production project
(define-public (create-production
    (ip-id uint)
    (title (string-ascii 100))
    (production-type (string-ascii 30))
    (budget uint)
    (current-timestamp uint))
  (let
    (
      (production-id (+ (var-get production-nonce) u1))
      (ownership (unwrap! (map-get? rights-ownership { ip-id: ip-id }) err-unauthorized))
    )
    (asserts! (is-eq tx-sender (get owner ownership)) err-unauthorized)
    
    (map-set productions
      { production-id: production-id }
      {
        producer: tx-sender,
        ip-id: ip-id,
        title: title,
        production-type: production-type,
        budget: budget,
        start-timestamp: current-timestamp,
        status: "development",
        revenue: u0,
        active: true
      }
    )
    
    (var-set production-nonce production-id)
    (ok production-id)
  )
)

;; Add production credit
(define-public (add-production-credit
    (production-id uint)
    (contributor principal)
    (role (string-ascii 50))
    (contribution-type (string-ascii 50))
    (current-timestamp uint))
  (let
    (
      (production (unwrap! (map-get? productions { production-id: production-id }) err-not-found))
    )
    (asserts! (is-eq tx-sender (get producer production)) err-unauthorized)
    (asserts! (get active production) err-production-inactive)
    
    (map-set production-credits
      { production-id: production-id, contributor: contributor }
      {
        role: role,
        credit-timestamp: current-timestamp,
        contribution-type: contribution-type,
        verified: true
      }
    )
    (ok true)
  )
)

;; Set royalty distribution rules
(define-public (set-royalty-rule
    (production-id uint)
    (beneficiary principal)
    (percentage uint)
    (rule-type (string-ascii 30)))
  (let
    (
      (production (unwrap! (map-get? productions { production-id: production-id }) err-not-found))
    )
    (asserts! (is-eq tx-sender (get producer production)) err-unauthorized)
    (asserts! (<= percentage u100) err-invalid-percentage)
    
    (map-set royalty-rules
      { production-id: production-id, beneficiary: beneficiary }
      {
        percentage: percentage,
        rule-type: rule-type,
        total-claimed: u0,
        active: true
      }
    )
    (ok true)
  )
)

;; Distribute production revenue
(define-public (distribute-revenue
    (production-id uint)
    (total-amount uint)
    (source (string-ascii 50))
    (current-timestamp uint)
    (beneficiaries (list 10 principal)))
  (let
    (
      (production (unwrap! (map-get? productions { production-id: production-id }) err-not-found))
      (ownership (unwrap! (map-get? rights-ownership { ip-id: (get ip-id production) }) err-not-found))
    )
    (asserts! (is-eq tx-sender (get producer production)) err-unauthorized)
    (asserts! (> total-amount u0) err-invalid-amount)
    
    ;; Update production revenue
    (map-set productions
      { production-id: production-id }
      (merge production { revenue: (+ (get revenue production) total-amount) })
    )
    
    ;; Distribute to beneficiaries
    (ok (map distribute-to-beneficiary beneficiaries))
  )
)

(define-private (distribute-to-beneficiary (beneficiary principal))
  (distribute-royalty (var-get production-nonce) beneficiary u1000000)
)

;; Add collaborator to IP
(define-public (add-collaborator
    (ip-id uint)
    (collaborator principal)
    (contribution-percentage uint)
    (role (string-ascii 50))
    (current-timestamp uint))
  (let
    (
      (ip (unwrap! (map-get? intellectual-property { ip-id: ip-id }) err-not-found))
    )
    (asserts! (is-eq tx-sender (get creator ip)) err-unauthorized)
    (asserts! (<= contribution-percentage u100) err-invalid-percentage)
    
    (map-set collaborations
      { ip-id: ip-id, collaborator: collaborator }
      {
        contribution-percentage: contribution-percentage,
        role: role,
        agreement-timestamp: current-timestamp,
        active: true
      }
    )
    (ok true)
  )
)

;; Update production status
(define-public (update-production-status
    (production-id uint)
    (new-status (string-ascii 20)))
  (let
    (
      (production (unwrap! (map-get? productions { production-id: production-id }) err-not-found))
    )
    (asserts! (is-eq tx-sender (get producer production)) err-unauthorized)
    
    (map-set productions
      { production-id: production-id }
      (merge production { status: new-status })
    )
    (ok true)
  )
)

;; Extend option period
(define-public (extend-option
    (option-id uint)
    (extension-days uint)
    (extension-fee uint)
    (current-timestamp uint))
  (let
    (
      (option (unwrap! (map-get? option-agreements { option-id: option-id }) err-not-found))
      (ip (unwrap! (map-get? intellectual-property { ip-id: (get ip-id option) }) err-not-found))
      (fee-amount (calculate-fee extension-fee))
      (creator-payment (- extension-fee fee-amount))
      (extension-seconds (* extension-days u86400))
    )
    (asserts! (is-eq tx-sender (get producer option)) err-unauthorized)
    (asserts! (get active option) err-option-expired)
    (asserts! (< (get extension-count option) u3) err-invalid-amount)
    
    ;; Transfer extension fee
    (try! (stx-transfer? creator-payment tx-sender (get creator ip)))
    (try! (stx-transfer? fee-amount tx-sender (as-contract tx-sender)))
    
    ;; Extend option
    (map-set option-agreements
      { option-id: option-id }
      (merge option {
        end-timestamp: (+ (get end-timestamp option) extension-seconds),
        extension-count: (+ (get extension-count option) u1)
      })
    )
    (ok true)
  )
)

;; Release expired option to make IP available again
(define-public (release-expired-option (ip-id uint) (current-timestamp uint))
  (let
    (
      (ip (unwrap! (map-get? intellectual-property { ip-id: ip-id }) err-not-found))
      (active-option-id (get active-option-id ip))
    )
    (asserts! (> active-option-id u0) err-not-found)
    
    (match (map-get? option-agreements { option-id: active-option-id })
      option
        (begin
          (asserts! (> current-timestamp (get end-timestamp option)) err-option-expired)
          (asserts! (not (get exercised option)) err-already-exists)
          
          ;; Mark option as inactive
          (map-set option-agreements
            { option-id: active-option-id }
            (merge option { active: false })
          )
          
          ;; Make IP available again
          (map-set intellectual-property
            { ip-id: ip-id }
            (merge ip {
              available: true,
              active-option-id: u0
            })
          )
          (ok true)
        )
      err-not-found
    )
  )
)

;; Read-only functions

(define-read-only (get-ip (ip-id uint))
  (map-get? intellectual-property { ip-id: ip-id })
)

(define-read-only (get-option (option-id uint))
  (map-get? option-agreements { option-id: option-id })
)

(define-read-only (get-ownership (ip-id uint))
  (map-get? rights-ownership { ip-id: ip-id })
)

(define-read-only (get-production (production-id uint))
  (map-get? productions { production-id: production-id })
)

(define-read-only (get-credit (production-id uint) (contributor principal))
  (map-get? production-credits { production-id: production-id, contributor: contributor })
)

(define-read-only (get-royalty-rule (production-id uint) (beneficiary principal))
  (map-get? royalty-rules { production-id: production-id, beneficiary: beneficiary })
)

(define-read-only (get-creator-profile (creator principal))
  (map-get? creators { creator: creator })
)

(define-read-only (get-collaboration (ip-id uint) (collaborator principal))
  (map-get? collaborations { ip-id: ip-id, collaborator: collaborator })
)

(define-read-only (check-option-active (option-id uint) (current-timestamp uint))
  (match (map-get? option-agreements { option-id: option-id })
    option
      (ok (and 
        (get active option)
        (<= current-timestamp (get end-timestamp option))
        (not (get exercised option))))
    (ok false)
  )
)

(define-read-only (get-total-ips)
  (ok (var-get ip-nonce))
)

(define-read-only (get-total-productions)
  (ok (var-get production-nonce))
)

(define-read-only (get-platform-fee-rate)
  (ok (var-get platform-fee))
)