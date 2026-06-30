export const MOCK_HAZARDS = [
  { id: '1', type: 'Pothole', severity: 'High', lat: 34.0522, lng: -118.2437, status: 'Reported', time: '2h ago' },
  { id: '2', type: 'Accident', severity: 'Critical', lat: 34.0550, lng: -118.2500, status: 'Verifying', time: '15m ago' },
  { id: '3', type: 'Roadblock', severity: 'Medium', lat: 34.0480, lng: -118.2400, status: 'Resolved', time: '1d ago' },
];

export const MOCK_REPORTS = [
  { id: 'r1', type: 'Pothole', location: 'Main St & 4th Ave', date: '2023-10-25', status: 'Pending' },
  { id: 'r2', type: 'Streetlight Out', location: 'Elm St', date: '2023-10-20', status: 'Fixed' },
];

export const MOCK_STATS = {
  reportsSubmitted: 12,
  hazardsAvoided: 45,
  communityPoints: 350,
};

export const MOCK_USER = {
  name: 'Alex Johnson',
  email: 'alex.j@example.com',
  avatar: 'https://i.pravatar.cc/150?u=alex',
  joined: 'March 2023'
};
