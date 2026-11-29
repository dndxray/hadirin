export type Lab = {
  id: string;
  courseId: string;      
  name: string;
  locationLabel?: string;   
  latitude: number;
  longitude: number;
  radiusMeters: number;
  graceMinutes: number;     
};