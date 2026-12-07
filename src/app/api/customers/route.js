import { NextResponse } from "next/server";

import {
  createCustomerService,
  getCustomersService,
  mergeDuplicateCustomersService,
} from "@/server/services/customerService";

export const GET = async () => {
  try {
    const customers = await getCustomersService();

    return NextResponse.json(customers);
  } catch (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }
};

export const POST = async (request) => {
  try {
    const body = await request.json();

    const customer = await createCustomerService(body);

    return NextResponse.json(customer, { status: 201 });
  } catch (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }
};

export const PATCH = async () => {
  try {
    const result = await mergeDuplicateCustomersService();

    return NextResponse.json({
      success: true,
      ...result,
    });
  } catch (error) {
    return NextResponse.json({ message: error.message }, { status: 500 });
  }
};
