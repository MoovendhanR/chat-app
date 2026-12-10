import mongoose from 'mongoose';

mongoose.set('strictQuery', true);

export async function connectDB(uri: string): Promise<void> {
  await mongoose.connect(uri);
  console.log(`MongoDB connected: ${mongoose.connection.host}/${mongoose.connection.name}`);
}

export async function disconnectDB(): Promise<void> {
  await mongoose.disconnect();
}
