# Anti-Ragging Complaint Portal

A comprehensive web application for reporting and managing ragging complaints with real-time analytics and PDF report generation.

## Features

### Student Portal
- **Login System**: Secure authentication for students
- **Anonymous Reporting**: Submit complaints without revealing identity
- **Complaint Tracking**: Track status (Pending, Under Review, Rejected, Resolved)
- **Dashboard**: View all your complaints and statistics

### Admin Portal
- **Admin Dashboard**: Overview of all complaints
- **Status Management**: Update complaint status
- **Real-time Analytics**:
  - Pie charts for complaints by department
  - Line charts for complaints over time
  - Heatmaps for ragging hotspots
- **PDF Report Generation**: Export detailed reports

## Tech Stack

- **Backend**: Node.js, Express.js
- **Database**: PostgreSQL
- **Frontend**: EJS Templates, CSS3
- **Charts**: Chart.js
- **PDF Generation**: PDFKit

## Installation

1. Clone the repository
2. Install dependencies:
   ```bash
   npm install
   ```

3. Set up PostgreSQL database

4. Copy `.env.example` to `.env` and configure your database credentials:
   ```bash
   cp .env.example .env
   ```

5. Initialize the database:
   ```bash
   npm run init-db
   ```

6. Start the server:
   ```bash
   npm start
   ```
   Or for development with auto-reload:
   ```bash
   npm run dev
   ```

7. Access the application at `http://localhost:3000`

## Default Admin Credentials

- **Email**: admin@college.edu
- **Password**: admin123

**⚠️ Change these credentials immediately after first login!**

## Database Schema

- **users**: Student and admin accounts
- **complaints**: All complaint records
- **complaint_tracking**: Status change history

## Security Features

- Bcrypt password hashing
- Session-based authentication
- Anonymous complaint support with unique tracking IDs
- SQL injection prevention with parameterized queries

## License

MIT
