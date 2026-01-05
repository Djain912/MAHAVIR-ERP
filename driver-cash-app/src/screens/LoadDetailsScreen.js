import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Animated,
} from 'react-native';
import { getDriverCurrentLoad, startDriverLoad } from '../services/driverLoadService';
import { getStoredUser } from '../services/authService';

export default function LoadDetailsScreen({ navigation, route }) {
  const [load, setLoad] = useState(route.params?.driverLoad || null);
  const [loading, setLoading] = useState(!route.params?.driverLoad);
  const [refreshing, setRefreshing] = useState(false);
  const [starting, setStarting] = useState(false);
  
  // Animation
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!load) {
      fetchLoadDetails();
    }
    
    // Start animation
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 400,
      useNativeDriver: true,
    }).start();
  }, []);

  const fetchLoadDetails = async () => {
    try {
      setLoading(true);
      const user = await getStoredUser();
      if (user) {
        const response = await getDriverCurrentLoad(user._id);
        setLoad(response.driverLoad);
      }
    } catch (error) {
      console.error('Error fetching load:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    fetchLoadDetails();
  };

  const handleStartDelivery = async () => {
    if (!load) return;
    
    try {
      setStarting(true);
      await startDriverLoad(load._id);
      // Refresh to get updated status
      await fetchLoadDetails();
    } catch (error) {
      console.error('Error starting delivery:', error);
      alert(error.response?.data?.message || 'Failed to start delivery');
    } finally {
      setStarting(false);
    }
  };

  const formatCurrency = (amount) => {
    return `₹${(amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#000000" />
        <Text style={styles.loadingText}>Loading load details...</Text>
      </View>
    );
  }

  // PickList Dropdown Component
  const PickListDropdown = ({ items, formatCurrency }) => {
    const [isExpanded, setIsExpanded] = useState(false);
    
    const totalValue = items.reduce((sum, item) => sum + ((item.sellQty || 0) * (item.mrp || 0)), 0);
    
    return (
      <View style={styles.section}>
        <TouchableOpacity 
          style={styles.dropdownHeader}
          onPress={() => setIsExpanded(!isExpanded)}
        >
          <View style={styles.dropdownHeaderLeft}>
            <Text style={styles.sectionTitle}>📦 Picklist Items ({items.length})</Text>
            <Text style={styles.dropdownSubtitle}>Total: {formatCurrency(totalValue)}</Text>
          </View>
          <Text style={styles.dropdownArrow}>{isExpanded ? '▲' : '▼'}</Text>
        </TouchableOpacity>
        
        {isExpanded && (
          <View style={styles.itemsCard}>
            {items.map((item, idx) => (
              <View key={idx} style={styles.itemRow}>
                <View style={styles.itemIndex}>
                  <Text style={styles.itemIndexText}>{idx + 1}</Text>
                </View>
                <View style={styles.itemDetails}>
                  <Text style={styles.itemName}>{item.itemName}</Text>
                  <Text style={styles.itemMeta}>
                    Qty: <Text style={styles.itemQty}>{item.sellQty || 0}</Text> | MRP: {formatCurrency(item.mrp)}
                  </Text>
                </View>
                <Text style={styles.itemTotal}>
                  {formatCurrency((item.sellQty || 0) * (item.mrp || 0))}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>
    );
  };

  if (!load) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyIcon}></Text>
        <Text style={styles.emptyText}>No active load found</Text>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
          <Text style={styles.backButtonText}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  // Group manual products by party
  const productsByParty = (load.manualProducts || []).reduce((acc, product) => {
    const partyKey = product.partyName || 'Unknown Party';
    if (!acc[partyKey]) {
      acc[partyKey] = {
        partyType: product.partyType,
        products: []
      };
    }
    acc[partyKey].products.push(product);
    return acc;
  }, {});

  return (
    <Animated.ScrollView
      style={[styles.container, { opacity: fadeAnim }]}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={['#000000']} />
      }
    >
      {/* Header Card */}
      <View style={styles.headerCard}>
        <View style={styles.headerTop}>
          <View>
            <Text style={styles.loadNumber}>{load.loadNumber || 'Load'}</Text>
            <Text style={styles.loadDate}>{formatDate(load.scheduledDate || load.loadDate)}</Text>
          </View>
          <View style={[
            styles.statusBadge,
            load.status === 'InProgress' ? styles.statusInProgress : styles.statusAssigned
          ]}>
            <Text style={[
              styles.statusText,
              load.status === 'InProgress' ? styles.statusTextInProgress : styles.statusTextAssigned
            ]}>
              {load.status === 'InProgress' ? 'In Progress' : 'Assigned'}
            </Text>
          </View>
        </View>

        {/* Total Expected Collection - Grand Total */}
        <View style={styles.totalSection}>
          <Text style={styles.totalLabel}>Total Expected Collection</Text>
          <Text style={styles.totalValue}>
            {formatCurrency(
              load.grandTotals?.totalExpectedCollection || 
              load.totalValue || 
              (load.pickListTotals?.totalMrpValue || 0) + 
              (load.manualProductsTotals?.totalValue || 0) + 
              (load.counterSalesTotals?.totalAmount || 0)
            )}
          </Text>
        </View>

        {/* Collection Breakdown */}
        <View style={styles.collectionBreakdown}>
          <View style={styles.breakdownRow}>
            <View style={styles.breakdownItem}>
              <Text style={styles.breakdownLabel}>Picklist</Text>
              <Text style={styles.breakdownValue}>
                {formatCurrency(load.pickListId?.totalCollected || load.pickListTotals?.totalCollected || load.pickListTotals?.totalMrpValue || 0)}
              </Text>
            </View>
            <View style={styles.breakdownItem}>
              <Text style={styles.breakdownLabel}>Manual</Text>
              <Text style={styles.breakdownValue}>
                {formatCurrency(load.manualProductsTotals?.totalValue || 0)}
              </Text>
            </View>
            <View style={styles.breakdownItem}>
              <Text style={styles.breakdownLabel}>Counter</Text>
              <Text style={styles.breakdownValue}>
                {formatCurrency(load.counterSalesTotals?.totalAmount || 0)}
              </Text>
            </View>
          </View>
        </View>

        {/* Start Delivery Button */}
        {load.status === 'Assigned' && (
          <TouchableOpacity
            style={styles.startButton}
            onPress={handleStartDelivery}
            disabled={starting}
          >
            <Text style={styles.startButtonText}>
              {starting ? 'Starting...' : 'Start Delivery'}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Picklist Info */}
      {load.pickListId && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Picklist Info</Text>
          <View style={styles.infoCard}>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Picklist #:</Text>
              <Text style={styles.infoValue}>{load.pickListId.pickListNumber || 'N/A'}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Vehicle:</Text>
              <Text style={styles.infoValue}>{load.pickListId.vehicleNumber || 'N/A'}</Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Route:</Text>
              <Text style={styles.infoValue}>{load.pickListId.route || 'N/A'}</Text>
            </View>
            {load.pickListId.salesMan && (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>Salesman:</Text>
                <Text style={styles.infoValue}>{load.pickListId.salesMan}</Text>
              </View>
            )}
            {/* Expected Collection from PDF - Use totalCollected as primary */}
            {(load.pickListId.totalCollected || load.pickListId.expectedCollection) > 0 && (
              <View style={[styles.infoRow, styles.highlightRow]}>
                <Text style={styles.infoLabel}>Expected Collection:</Text>
                <Text style={[styles.infoValue, styles.moneyValue]}>
                  {formatCurrency(load.pickListId.totalCollected || load.pickListId.expectedCollection)}
                </Text>
              </View>
            )}
            {/* Total Collected from PDF */}
            {load.pickListId.totalCollected > 0 && (
              <View style={[styles.infoRow, styles.highlightRow]}>
                <Text style={styles.infoLabel}>Total Collected:</Text>
                <Text style={[styles.infoValue, styles.moneyGreen]}>
                  {formatCurrency(load.pickListId.totalCollected)}
                </Text>
              </View>
            )}
            {/* Items & Quantities */}
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Total Items:</Text>
              <Text style={styles.infoValue}>
                {load.pickListTotals?.totalItems || load.pickListItems?.length || 0}
              </Text>
            </View>
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Sell Qty:</Text>
              <Text style={styles.infoValue}>{load.pickListTotals?.totalSellQty || 0}</Text>
            </View>
          </View>
        </View>
      )}

      {/* Summary Stats - Value Based */}
      <View style={styles.statsRow}>
        <View style={[styles.statCard, styles.statPicklist]}>
          <Text style={styles.statValue}>
            {formatCurrency(load.pickListId?.totalCollected || load.pickListTotals?.totalCollected || load.pickListTotals?.totalMrpValue || 0)}
          </Text>
          <Text style={styles.statLabel}>Picklist Value</Text>
          <Text style={styles.statSubLabel}>{load.pickListItems?.length || 0} items</Text>
        </View>
        <View style={[styles.statCard, styles.statManual]}>
          <Text style={styles.statValue}>
            {formatCurrency(load.manualProductsTotals?.totalValue || 0)}
          </Text>
          <Text style={styles.statLabel}>Manual Value</Text>
          <Text style={styles.statSubLabel}>{load.manualProducts?.length || 0} products</Text>
        </View>
        <View style={[styles.statCard, styles.statCounter]}>
          <Text style={styles.statValue}>
            {formatCurrency(load.counterSalesTotals?.totalAmount || 0)}
          </Text>
          <Text style={styles.statLabel}>Counter Value</Text>
          <Text style={styles.statSubLabel}>{load.counterSaleOrders?.length || 0} orders</Text>
        </View>
      </View>

      {/* Picklist Items - Collapsible Dropdown */}
      {(load.pickListItems || []).length > 0 && (
        <PickListDropdown 
          items={load.pickListItems} 
          formatCurrency={formatCurrency}
        />
      )}

      {/* Manual Products by Party */}
      {Object.keys(productsByParty).length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Manual Products - Delivery Details</Text>
          
          {Object.entries(productsByParty).map(([partyName, data], partyIdx) => (
            <View key={partyIdx} style={styles.partyCard}>
              <View style={styles.partyHeader}>
                <View style={[
                  styles.partyTypeBadge,
                  data.partyType === 'Wholesaler' ? styles.wholesalerBadge : styles.retailerBadge
                ]}>
                  <Text style={[
                    styles.partyTypeText,
                    data.partyType === 'Wholesaler' ? styles.wholesalerText : styles.retailerText
                  ]}>
                    {data.partyType === 'Wholesaler' ? 'Wholesaler' : 'Retailer'}
                  </Text>
                </View>
                <Text style={styles.partyName}>{partyName}</Text>
              </View>
              
              <View style={styles.partyProducts}>
                {data.products.map((product, prodIdx) => (
                  <View key={prodIdx} style={styles.productRow}>
                    <View style={styles.productInfo}>
                      <Text style={styles.productName}>{product.productName}</Text>
                      {product.productCode && (
                        <Text style={styles.productCode}>Code: {product.productCode}</Text>
                      )}
                    </View>
                    <View style={styles.productQtyPrice}>
                      <Text style={styles.productQty}>×{product.quantity}</Text>
                      <Text style={styles.productPrice}>{formatCurrency(product.mrp)}</Text>
                    </View>
                  </View>
                ))}
              </View>
              
              <View style={styles.partyTotal}>
                <Text style={styles.partyTotalLabel}>Total for {partyName}:</Text>
                <Text style={styles.partyTotalValue}>
                  {formatCurrency(data.products.reduce((sum, p) => sum + (p.quantity * p.mrp), 0))}
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* Counter Sale Orders */}
      {(load.counterSaleOrders || []).length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Counter Sale Orders ({load.counterSaleOrders.length})</Text>
          
          {load.counterSaleOrders.map((order, idx) => {
            const orderData = order.orderId || order;
            return (
              <View key={idx} style={styles.counterSaleCard}>
                <View style={styles.counterSaleHeader}>
                  <Text style={styles.counterSaleNumber}>
                    {orderData.orderNumber || order.orderNumber || `Order ${idx + 1}`}
                  </Text>
                  <Text style={styles.counterSaleAmount}>
                    {formatCurrency(orderData.totalAmount || order.totalAmount)}
                  </Text>
                </View>
                <View style={styles.counterSaleCustomer}>
                  <Text style={styles.customerIcon}></Text>
                  <Text style={styles.customerName}>
                    {orderData.customerName || order.customerName || 'Walk-in Customer'}
                  </Text>
                </View>
                {orderData.customerPhone && (
                  <Text style={styles.customerPhone}>{orderData.customerPhone}</Text>
                )}
                {orderData.customerAddress && (
                  <Text style={styles.customerAddress}>{orderData.customerAddress}</Text>
                )}
                
                {/* Order Items */}
                {(orderData.items || order.items || []).length > 0 && (
                  <View style={styles.orderItems}>
                    <Text style={styles.orderItemsTitle}>Items:</Text>
                    {(orderData.items || order.items).map((item, itemIdx) => (
                      <View key={itemIdx} style={styles.orderItemRow}>
                        <Text style={styles.orderItemName} numberOfLines={1}>
                          {item.productName || item.name}
                        </Text>
                        <Text style={styles.orderItemQty}>×{item.quantity}</Text>
                        <Text style={styles.orderItemPrice}>
                          {formatCurrency(item.price || item.mrp)}
                        </Text>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            );
          })}
        </View>
      )}

      {/* Assigned Parties */}
      {(load.assignedParties || []).length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>👥 Assigned Parties ({load.assignedParties.length})</Text>
          <View style={styles.partiesGrid}>
            {load.assignedParties.map((party, idx) => (
              <View key={idx} style={styles.partyChip}>
                <Text style={styles.partyChipText}>
                  {party.partyName || party.partyId?.name || `Party ${idx + 1}`}
                </Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {/* Bottom Padding */}
      <View style={{ height: 30 }} />
    </Animated.ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
  },
  loadingText: {
    marginTop: 12,
    color: '#64748B',
    fontSize: 14,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    padding: 20,
  },
  emptyIcon: {
    fontSize: 60,
    marginBottom: 16,
  },
  emptyText: {
    fontSize: 18,
    color: '#64748B',
    marginBottom: 20,
  },
  backButton: {
    backgroundColor: '#000000',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  backButtonText: {
    color: '#FFFFFF',
    fontWeight: '600',
  },

  // Header Card
  headerCard: {
    backgroundColor: '#FFFFFF',
    margin: 16,
    borderRadius: 16,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 4,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 16,
  },
  loadNumber: {
    fontSize: 20,
    fontWeight: '800',
    color: '#111827',
  },
  loadDate: {
    fontSize: 14,
    color: '#64748B',
    marginTop: 4,
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
  },
  statusAssigned: {
    backgroundColor: '#DCFCE7',
  },
  statusInProgress: {
    backgroundColor: '#FEF3C7',
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
  },
  statusTextAssigned: {
    color: '#16A34A',
  },
  statusTextInProgress: {
    color: '#D97706',
  },
  totalSection: {
    backgroundColor: '#F0FDF4',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginBottom: 16,
  },
  totalLabel: {
    fontSize: 13,
    color: '#16A34A',
    marginBottom: 4,
  },
  totalValue: {
    fontSize: 28,
    fontWeight: '800',
    color: '#059669',
  },
  
  // Collection Breakdown
  collectionBreakdown: {
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    padding: 12,
    marginBottom: 16,
  },
  breakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  breakdownItem: {
    flex: 1,
    alignItems: 'center',
  },
  breakdownLabel: {
    fontSize: 11,
    color: '#64748B',
    marginBottom: 4,
  },
  breakdownValue: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
  },
  
  startButton: {
    backgroundColor: '#000000',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  startButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },

  // Section
  section: {
    marginHorizontal: 16,
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1E293B',
    marginBottom: 12,
  },

  // Info Card
  infoCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  infoLabel: {
    fontSize: 14,
    color: '#64748B',
  },
  infoValue: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1E293B',
  },
  highlightRow: {
    backgroundColor: '#F0FDF4',
    marginHorizontal: -16,
    paddingHorizontal: 16,
    borderBottomColor: '#DCFCE7',
  },
  moneyValue: {
    color: '#059669',
    fontWeight: '700',
  },
  moneyGreen: {
    color: '#16A34A',
    fontWeight: '700',
  },

  // Stats Row
  statsRow: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginBottom: 16,
    gap: 8,
  },
  statCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
    borderWidth: 1,
  },
  statPicklist: {
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
  },
  statManual: {
    borderColor: '#FDE68A',
    backgroundColor: '#FFFBEB',
  },
  statCounter: {
    borderColor: '#DDD6FE',
    backgroundColor: '#F5F3FF',
  },
  statValue: {
    fontSize: 14,
    fontWeight: '800',
    color: '#111827',
  },
  statLabel: {
    fontSize: 10,
    color: '#64748B',
    marginTop: 4,
    textAlign: 'center',
  },
  statSubLabel: {
    fontSize: 9,
    color: '#94A3B8',
    marginTop: 2,
  },

  // Items Card
  itemsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  itemIndex: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  itemIndexText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  itemDetails: {
    flex: 1,
  },
  itemName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1E293B',
    marginBottom: 2,
  },
  itemMeta: {
    fontSize: 12,
    color: '#64748B',
  },
  itemQty: {
    fontWeight: '700',
    color: '#059669',
  },
  itemTotal: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
  },

  // Party Card (Manual Products)
  partyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    marginBottom: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  partyHeader: {
    backgroundColor: '#F8FAFC',
    padding: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  partyTypeBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    marginBottom: 6,
  },
  wholesalerBadge: {
    backgroundColor: '#DBEAFE',
  },
  retailerBadge: {
    backgroundColor: '#DCFCE7',
  },
  partyTypeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  wholesalerText: {
    color: '#2563EB',
  },
  retailerText: {
    color: '#16A34A',
  },
  partyName: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1E293B',
  },
  partyProducts: {
    padding: 12,
  },
  productRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  productInfo: {
    flex: 1,
  },
  productName: {
    fontSize: 14,
    fontWeight: '500',
    color: '#1E293B',
  },
  productCode: {
    fontSize: 11,
    color: '#94A3B8',
  },
  productQtyPrice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  productQty: {
    fontSize: 14,
    fontWeight: '700',
    color: '#059669',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  productPrice: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1E293B',
    minWidth: 70,
    textAlign: 'right',
  },
  partyTotal: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F0FDF4',
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: '#DCFCE7',
  },
  partyTotalLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#16A34A',
  },
  partyTotalValue: {
    fontSize: 16,
    fontWeight: '800',
    color: '#059669',
  },

  // Counter Sale Card
  counterSaleCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    marginBottom: 12,
    padding: 14,
    borderWidth: 1,
    borderColor: '#DDD6FE',
  },
  counterSaleHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  counterSaleNumber: {
    fontSize: 15,
    fontWeight: '700',
    color: '#7C3AED',
  },
  counterSaleAmount: {
    fontSize: 16,
    fontWeight: '800',
    color: '#059669',
  },
  counterSaleCustomer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  customerIcon: {
    fontSize: 14,
    marginRight: 6,
  },
  customerName: {
    fontSize: 14,
    fontWeight: '600',
    color: '#1E293B',
  },
  customerPhone: {
    fontSize: 13,
    color: '#64748B',
    marginLeft: 22,
    marginBottom: 2,
  },
  customerAddress: {
    fontSize: 13,
    color: '#64748B',
    marginLeft: 22,
  },
  orderItems: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  orderItemsTitle: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
    marginBottom: 6,
  },
  orderItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
  },
  orderItemName: {
    flex: 1,
    fontSize: 13,
    color: '#374151',
  },
  orderItemQty: {
    fontSize: 13,
    fontWeight: '600',
    color: '#059669',
    marginHorizontal: 10,
  },
  orderItemPrice: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1E293B',
    minWidth: 60,
    textAlign: 'right',
  },

  // Parties Grid
  partiesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  partyChip: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  partyChipText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#16A34A',
  },
  
  // Dropdown styles
  dropdownHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 8,
  },
  dropdownHeaderLeft: {
    flex: 1,
  },
  dropdownSubtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  dropdownArrow: {
    fontSize: 14,
    color: '#64748B',
    marginLeft: 8,
  },
});
