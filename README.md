# DailyHire – Daily Wage Worker Hiring Platform

<p align="center">
  **Connecting Customers with Trusted Local Workers**
</p>

DailyHire is a web-based platform designed to connect customers with daily-wage workers and local service professionals. It helps customers discover workers, request services, manage bookings and communicate with workers through a centralized platform.

## Key Features

- **Dual Role Support:** Separate registration and login for Customers and Workers (Helpers).
- **Worker Discovery:** Browse workers by profession, ratings and location.
- **Interactive Map:** Location-based distance calculation and worker discovery using Leaflet.
- **Worker Verification:** Government ID details and proof submission with an admin approval workflow.
- **Booking Management:** Create and manage service bookings with status updates.
- **In-App Messaging:** Direct communication between customers and assigned workers.
- **Worker Profiles:** Manage professional details, skills, experience and availability.
- **Admin Dashboard:** Manage users, review worker applications and monitor platform statistics.
- **Payout Details:** Support for UPI and bank account information.
- **Database Fallback:** MongoDB integration with an in-memory fallback for local development.

## Technology Stack

| Category | Technologies |
|---|---|
| Frontend | HTML, CSS, JavaScript, React.js, Next.js |
| Backend | Node.js, Express.js |
| Database | MongoDB, Mongoose |
| UI & Animation | Tailwind CSS, Framer Motion |
| Authentication | JWT, bcryptjs |
| Tools | Git, GitHub, VS Code |

## Project Structure

```text
DailyHire-v2/
│
├── app/                    # Application pages
├── components/             # Reusable UI components
├── hooks/                  # Custom React hooks
├── lib/                    # API and authentication utilities
├── public/                 # Static assets
├── api/                    # API entry point
│
├── server/
│   ├── db.js               # Database configuration
│   ├── index.js            # Express server
│   ├── middleware/         # Authentication middleware
│   └── routes/             # API routes
│
├── static-frontend/
│   ├── css/
│   ├── js/
│   ├── pages/
│   └── index.html
│
├── package.json
├── .gitignore
└── README.md
```


## Installation & Setup

### 1. Prerequisites

- Node.js v18 or higher
- npm
- MongoDB (optional for local development with fallback mode)

### 2. Clone Repository

```bash
git clone https://github.com/JaswantSingh45/DailyHire-v2.git
cd DailyHire-v2
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Create a `.env` file in the project root using `.env.example` as a template.

```env
MONGODB_URI=mongodb://127.0.0.1:27017/dailyhire
PORT=5001
JWT_SECRET=replace-with-a-long-random-secret
```

### 5. Start the Application

Run the following command:

```bash
npm run dev
```

### 6. Open in Browser

```text
http://localhost:5001/static-frontend/index.html
```

## Application Workflow

1. Customers register and explore available workers.
2. Workers register and submit their professional and verification details.
3. Administrators review worker applications.
4. Customers create service bookings.
5. Workers manage their assigned bookings.
6. Customers and workers communicate through in-app messaging.

## Developer

**Jaswant Singh**

B.Tech – Computer Science Engineering

GitHub: [JaswantSingh45](https://github.com/JaswantSingh45)

LinkedIn: [Jaswant Singh](https://www.linkedin.com/in/jaswant-singh-b51a15298/)

## Repository

[View DailyHire-v2 on GitHub](https://github.com/JaswantSingh45/DailyHire-v2)

---

*Developed as a Full Stack Web Development project.*
