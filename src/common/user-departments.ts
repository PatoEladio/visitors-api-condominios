import { HttpException } from '@nestjs/common';
import { PrismaService } from 'src/prisma/prisma.service';

export interface UserDepartmentInfo {
  id: string;
  name: string;
  location: string;
}

// Departamentos asignados a cada usuario: Map<userId, departamentos>
export async function departmentsByUser(
  prisma: PrismaService,
  userIds: string[],
): Promise<Map<string, UserDepartmentInfo[]>> {
  const result = new Map<string, UserDepartmentInfo[]>();
  if (userIds.length === 0) return result;
  const rows = await prisma.db.orm.visitors_db.UserDepartment
    .where((ud) => ud.userId.in(userIds))
    .include('department', (d) => d.select('id', 'name', 'location', 'isActive'))
    .all();
  for (const row of rows) {
    const d = row.department;
    if (!d || d.isActive === false) continue;
    const list = result.get(row.userId) ?? [];
    list.push({ id: d.id, name: d.name, location: d.location });
    result.set(row.userId, list);
  }
  for (const list of result.values()) list.sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }));
  return result;
}

// Valida la lista de ids (sin repetidos) y que todos sean departamentos activos de la empresa
export async function normalizeDepartmentIds(
  prisma: PrismaService,
  companyId: string,
  departmentIds: unknown,
): Promise<string[]> {
  if (!Array.isArray(departmentIds)) {
    throw new HttpException('departmentIds debe ser una lista de departamentos', 400);
  }
  const ids = [...new Set(departmentIds.map((id) => String(id)))];
  if (ids.length === 0) return ids;
  const found = await prisma.db.orm.visitors_db.Department
    .where({ companyId, isActive: true })
    .where((d) => d.id.in(ids))
    .select('id')
    .all();
  if (found.length !== ids.length) {
    throw new HttpException('Alguno de los departamentos seleccionados no existe', 400);
  }
  return ids;
}

// Reemplaza los departamentos del usuario por la lista indicada
export async function setUserDepartments(prisma: PrismaService, userId: string, departmentIds: string[]) {
  const model = prisma.db.orm.visitors_db.UserDepartment;
  await model.where({ userId }).deleteAll();
  for (const departmentId of departmentIds) {
    await model.create({ userId, departmentId });
  }
}
